import { describe, expect, it } from 'vitest';
import { DEMO_PRESETS } from './presets';
import { analyzeOffer } from './ruleEngine';

describe('analyzeOffer', () => {
  it('flags the fake TCS QR UPI quishing preset as high risk', () => {
    const result = analyzeOffer(DEMO_PRESETS[0]);
    const signalIds = result.signals.map((signal) => signal.id);

    expect(result.riskLevel).toBe('HIGH');
    expect(signalIds).toContain('qr-upi-quishing');
    expect(signalIds).toContain('dom-free-webmail');
  });

  it('uses the upfront fee, not the stipend, as monetary evidence for TCS', () => {
    const result = analyzeOffer(DEMO_PRESETS[0]);
    const feeSignal = result.signals.find((signal) => signal.id === 'pay-rupee-demand');

    expect(feeSignal?.evidence).toBe('Rs. 1,499');
    expect(feeSignal?.evidence).not.toContain('25,000');
  });

  it('does not classify a stipend amount as an upfront payment demand', () => {
    const result = analyzeOffer({
      offerText: 'We pay a monthly stipend of Rs. 25,000/month for this internship role.',
      vector: 'EMAIL_OFFER',
    });

    expect(result.signals.map((signal) => signal.id)).not.toContain('pay-rupee-demand');
  });

  it('flags the fake Amazon lookalike portal and upfront fee', () => {
    const result = analyzeOffer(DEMO_PRESETS[1]);
    const signalIds = result.signals.map((signal) => signal.id);

    expect(result.riskLevel).toBe('HIGH');
    expect(signalIds.some((id) => id.startsWith('dom-lookalike-'))).toBe(true);
    expect(signalIds).toContain('pay-upfront-fee');
  });

  it('detects fake brand domains but allows official subdomains', () => {
    const fakeDomain = analyzeOffer({
      offerText: 'TCS internship application',
      offerUrl: 'https://fake-tcs.com/apply',
      vector: 'PHISHING_URL',
    });
    const officialDomain = analyzeOffer({
      offerText: 'TCS internship application',
      offerUrl: 'https://careers.tcs.com/apply',
      vector: 'PHISHING_URL',
    });

    expect(fakeDomain.signals.some((signal) => signal.id.startsWith('dom-lookalike-'))).toBe(true);
    expect(officialDomain.signals.some((signal) => signal.id.startsWith('dom-lookalike-'))).toBe(false);
  });

  it('extracts and deduplicates free webmail addresses in the offer text', () => {
    const result = analyzeOffer({
      offerText: 'TCS hiring contact: tcs.hr+campus@gmail.com',
      senderEmail: 'tcs.hr+campus@gmail.com',
      vector: 'EMAIL_OFFER',
    });
    const webmailSignals = result.signals.filter((signal) => signal.id === 'dom-free-webmail');

    expect(webmailSignals).toHaveLength(1);
    expect(webmailSignals[0].evidence).toBe('tcs.hr+campus@gmail.com');
  });

  it('keeps a single free-email signal in the low-risk range', () => {
    const result = analyzeOffer({
      offerText: 'Please contact candidate.services@gmail.com for interview details.',
      senderEmail: 'candidate.services@gmail.com',
      vector: 'EMAIL_OFFER',
    });

    expect(result.score).toBeGreaterThanOrEqual(15);
    expect(result.score).toBeLessThanOrEqual(25);
    expect(result.riskLevel).toBe('LOW');
  });

  it('lands three moderate signals in the medium-risk range', () => {
    const result = analyzeOffer({
      offerText:
        'Urgent: contact the recruiter on WhatsApp immediately to confirm your interview and join onboarding.',
      senderEmail: 'recruiter@gmail.com',
      vector: 'WHATSAPP_TEXT',
    });

    expect(result.score).toBeGreaterThanOrEqual(40);
    expect(result.score).toBeLessThanOrEqual(60);
    expect(result.riskLevel).toBe('MEDIUM');
  });

  it('keeps blocked private destinations in the severe-risk range', () => {
    const result = analyzeOffer({
      offerText: 'Complete verification using this portal.',
      offerUrl: 'http://127.0.0.1/verify',
      vector: 'PHISHING_URL',
    });

    expect(result.score).toBeGreaterThanOrEqual(75);
    expect(result.score).toBeLessThanOrEqual(100);
    expect(result.riskLevel).toBe('HIGH');
    expect(result.signals.some((signal) => signal.id.startsWith('dom-ssrf-blocked-'))).toBe(true);
  });

  it('detects every mentioned brand on a multi-brand lookalike host', () => {
    const result = analyzeOffer({
      offerText: 'TCS and Amazon internship applications: https://tcs-amazon-careers.xyz/apply',
      vector: 'PHISHING_URL',
    });
    const lookalike = result.signals.find((signal) => signal.id === 'dom-lookalike-tcs-amazon-careers.xyz');

    expect(lookalike?.title).toContain('TCS');
    expect(lookalike?.title).toContain('AMAZON');
  });

  it('cleans URL punctuation and checks each host only once', () => {
    const result = analyzeOffer({
      offerText:
        'TCS application: https://fake-tcs.xyz/apply. Then https://fake-tcs.xyz/portal! HTTP://fake-tcs.xyz/secure',
      offerUrl: 'https://fake-tcs.xyz/offer.',
      vector: 'PHISHING_URL',
    });
    const hostSignalIds = result.signals
      .filter((signal) => signal.id.endsWith('fake-tcs.xyz'))
      .map((signal) => signal.id);

    expect(result.extractedUrls).toContain('https://fake-tcs.xyz/apply');
    expect(result.extractedUrls).toContain('https://fake-tcs.xyz/offer');
    expect(hostSignalIds).toEqual(
      expect.arrayContaining([
        'dom-tld-fake-tcs.xyz',
        'dom-insecure-http-fake-tcs.xyz',
        'dom-lookalike-fake-tcs.xyz',
      ]),
    );
    expect(new Set(hostSignalIds).size).toBe(hostSignalIds.length);
  });

  it('detects small verification fees', () => {
    const result = analyzeOffer({
      offerText: 'Pay ₹99 verification fee to confirm the placement.',
      vector: 'WHATSAPP_TEXT',
    });

    expect(result.signals.map((signal) => signal.id)).toContain('pay-rupee-demand');
  });

  it('keeps the legitimate Razorpay campus offer low risk', () => {
    const result = analyzeOffer(DEMO_PRESETS[3]);

    expect(result.riskLevel).toBe('LOW');
    expect(result.score).toBeLessThan(40);
  });

  it('keeps every demo preset score aligned with its advertised risk badge', () => {
    for (const preset of DEMO_PRESETS) {
      const result = analyzeOffer(preset);

      expect(result.riskLevel).toBe(preset.badge);
      if (preset.id === 'telegram-task-scam') {
        expect(result.score).toBeGreaterThanOrEqual(40);
        expect(result.score).toBeLessThanOrEqual(59);
      }
    }
  });

  it('produces a consistent fingerprint in the documented format', () => {
    const first = analyzeOffer(DEMO_PRESETS[0]).fingerprint;
    const second = analyzeOffer(DEMO_PRESETS[0]).fingerprint;

    expect(first).toBe(second);
    expect(first).toMatch(/^OG-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
  });
});
