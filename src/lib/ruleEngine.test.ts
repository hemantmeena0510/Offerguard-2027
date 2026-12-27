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

  it('keeps the legitimate Razorpay campus offer low risk', () => {
    const result = analyzeOffer(DEMO_PRESETS[3]);

    expect(result.riskLevel).toBe('LOW');
    expect(result.score).toBeLessThan(28);
  });

  it('produces a consistent fingerprint in the documented format', () => {
    const first = analyzeOffer(DEMO_PRESETS[0]).fingerprint;
    const second = analyzeOffer(DEMO_PRESETS[0]).fingerprint;

    expect(first).toBe(second);
    expect(first).toMatch(/^OG-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
  });
});
