import { extractCleanUrls, parseQrPayload } from './qrDecoder';
import type {
  MatchedSignal,
  QrDecodeResult,
  RiskLevel,
  ScanInput,
  ScanResult,
} from '../types/scan';

const UPI_REGEX = /\b[a-zA-Z0-9._-]{2,}@(okaxis|okhdfcbank|okicici|oksbi|ybl|ibl|axl|paytm|upi|apl|fbl)\b/gi;
const EMAIL_REGEX = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;
const CURRENCY_AMOUNT_REGEX = /(?:rs\.?|inr|₹)\s*\d[\d,]*(?:\.\d{1,2})?/gi;
const COMPENSATION_CONTEXT_REGEX =
  /\b(?:stipend|salary|ctc|package|compensation|earn(?:ing)?s?|lpa)\b|\bper\s+(?:month|mo)\b|\/\s*(?:month|mo)\b/i;
const PAYMENT_CONTEXT_REGEX =
  /\b(?:pay(?:ment)?|fee|deposit|refundable|registration|verification|onboarding|laptop|security|charge|transfer|upi|processing)\b/i;
const AMOUNT_CONTEXT_RADIUS = 80;

const FREE_WEBMAIL_DOMAINS = [
  'gmail.com',
  'yahoo.com',
  'yahoo.in',
  'outlook.com',
  'hotmail.com',
  'rediffmail.com',
  'proton.me',
  'protonmail.com',
];

const IMPERSONATED_BRANDS = [
  'tcs',
  'infosys',
  'wipro',
  'google',
  'amazon',
  'microsoft',
  'deloitte',
  'accenture',
  'flipkart',
  'swiggy',
  'zomato',
  'razorpay',
  'hdfc',
  'icici',
  'cognizant',
  'capgemini',
  'ibm',
  'meta',
];

const SHORTENER_DOMAINS = [
  'bit.ly',
  'tinyurl.com',
  't.co',
  'cutt.ly',
  'rb.gy',
  'is.gd',
  'shorturl.at',
  'rebrand.ly',
];

const HIGH_RISK_TLDS = [
  '.xyz',
  '.top',
  '.click',
  '.tk',
  '.ml',
  '.ga',
  '.cf',
  '.buzz',
  '.work',
  '.online',
  '.site',
  '.icu',
];

const CATEGORY_CAPS: Record<MatchedSignal['layer'], number> = {
  PAYMENT_TRAP: 55,
  URGENCY_COERCION: 35,
  DOMAIN_IDENTITY: 45,
  QUISHING_QR: 50,
};

function computeDeterministicFingerprint(raw: string): string {
  // Fast deterministic 64-bit FNV-1a hex fingerprint (raw text never leaves client)
  let h1 = 0xdeadbeef ^ raw.length;
  let h2 = 0x41c6ce57 ^ raw.length;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex = ((h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')).toUpperCase();
  return `OG-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}

function getHostname(urlStr: string): string | null {
  try {
    return new URL(urlStr).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function isPrivateOrLocalHost(host: string): boolean {
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return true;
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!ipv4) return host.includes(':');
  const [first, second] = ipv4.slice(1).map(Number);
  return first === 0
    || first === 10
    || first === 127
    || first >= 224
    || (first === 169 && second === 254)
    || (first === 172 && second >= 16 && second <= 31)
    || (first === 192 && second === 168);
}

function distanceToNearestContext(
  text: string,
  start: number,
  end: number,
  contextRegex: RegExp,
): number {
  const contextPattern = new RegExp(contextRegex.source, `${contextRegex.flags}g`);
  const before = text.slice(Math.max(0, start - AMOUNT_CONTEXT_RADIUS), start);
  const after = text.slice(end, end + AMOUNT_CONTEXT_RADIUS);
  let nearestBefore = Number.POSITIVE_INFINITY;

  for (const match of before.matchAll(contextPattern)) {
    nearestBefore = before.length - (match.index ?? 0) - match[0].length;
  }

  const afterPattern = new RegExp(contextRegex.source, contextRegex.flags);
  const afterMatch = after.match(afterPattern);
  const nearestAfter = afterMatch?.index ?? Number.POSITIVE_INFINITY;
  return Math.min(nearestBefore, nearestAfter);
}

function findExplicitPayAmount(text: string): string | undefined {
  const candidates = Array.from(text.matchAll(CURRENCY_AMOUNT_REGEX))
    .map((match) => {
      const evidence = match[0];
      const start = match.index ?? 0;
      const end = start + evidence.length;
      return {
        evidence,
        start,
        paymentDistance: distanceToNearestContext(text, start, end, PAYMENT_CONTEXT_REGEX),
        compensationDistance: distanceToNearestContext(text, start, end, COMPENSATION_CONTEXT_REGEX),
      };
    })
    .filter((candidate) =>
      candidate.paymentDistance <= AMOUNT_CONTEXT_RADIUS
      && candidate.paymentDistance < candidate.compensationDistance,
    )
    .sort((left, right) =>
      left.paymentDistance - right.paymentDistance || left.start - right.start,
    );

  return candidates[0]?.evidence;
}

function buildComplaintDraft(
  score: number,
  riskLevel: RiskLevel,
  signals: MatchedSignal[],
  urls: string[],
  upiIds: string[],
  senderEmail?: string,
  fingerprint?: string
): string {
  const signalList = signals.map((s, i) => `${i + 1}. [${s.layer}] ${s.title}: ${s.detail}`).join('\n');
  return [
    'INCIDENT SUMMARY FOR NATIONAL CYBER CRIME REPORTING PORTAL (cybercrime.gov.in / Helpline 1930)',
    `Category: Online Job / Internship Fraud (Quishing / Phishing)`,
    `OfferGuard Risk Assessment: ${riskLevel} (${score}/100) | Hash ID: ${fingerprint ?? 'N/A'}`,
    senderEmail ? `Suspected Sender Email: ${senderEmail}` : null,
    upiIds.length ? `Suspected UPI IDs: ${upiIds.join(', ')}` : null,
    urls.length ? `Suspected URLs: ${urls.join(', ')}` : null,
    '',
    'Observed Red-Flag Indicators:',
    signalList || 'None recorded.',
    '',
    'Action Requested: Please flag the above UPI IDs/URLs and preserve transaction trails if payment was initiated.',
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
}

export function analyzeOffer(input: ScanInput): ScanResult {
  const signals: MatchedSignal[] = [];
  const text = input.offerText.trim();
  const lower = text.toLowerCase();
  const senderEmail = input.senderEmail?.trim().toLowerCase() ?? '';
  const qrDecoded: QrDecodeResult | null = input.qrPayload?.trim()
    ? parseQrPayload(input.qrPayload)
    : null;

  // Gather all URLs across text, explicit URL box, and QR payload
  const urlSet = new Set<string>();
  for (const u of extractCleanUrls(text)) urlSet.add(u);
  if (input.offerUrl?.trim()) {
    const trimmedUrl = input.offerUrl.trim();
    const normalizedUrl = /^https?:\/\//i.test(trimmedUrl) ? trimmedUrl : `https://${trimmedUrl}`;
    for (const url of extractCleanUrls(normalizedUrl)) urlSet.add(url);
  }
  if (qrDecoded) {
    for (const u of qrDecoded.extractedUrls) urlSet.add(u);
  }
  const extractedUrls = Array.from(urlSet);

  // Gather all UPI IDs across text and QR payload
  const upiSet = new Set<string>();
  for (const u of text.match(UPI_REGEX) ?? []) upiSet.add(u.toLowerCase());
  if (qrDecoded?.upiVpa) upiSet.add(qrDecoded.upiVpa.toLowerCase());
  const extractedUpiIds = Array.from(upiSet);

  // --- LAYER 1: PAYMENT & FEE TRAPS ---
  const feeMatch = text.match(
    /(registration|onboarding|security|laptop|training|verification|processing|kit|id\s*card)\s*(fee|deposit|charge|amount|payment)/i
  );
  if (feeMatch) {
    signals.push({
      id: 'pay-upfront-fee',
      layer: 'PAYMENT_TRAP',
      title: 'Upfront Fee or Refundable Deposit Demand',
      detail: 'Legitimate Indian internships and recruiters never charge registration, laptop, or verification fees.',
      weight: 55,
      evidence: feeMatch[0],
    });
  }

  const rupeeAsk = findExplicitPayAmount(text);
  if (rupeeAsk) {
    signals.push({
      id: 'pay-rupee-demand',
      layer: 'PAYMENT_TRAP',
      title: 'Explicit Monetary Transfer Requested',
      detail: `Offer asks the candidate to pay ${rupeeAsk} during hiring or onboarding.`,
      weight: 45,
      evidence: rupeeAsk,
    });
  }

  if (extractedUpiIds.length > 0) {
    signals.push({
      id: 'pay-personal-upi',
      layer: 'PAYMENT_TRAP',
      title: 'Personal UPI Handle Detected',
      detail: 'Payment is directed to a personal/consumer UPI VPA rather than a verified corporate gateway.',
      weight: 35,
      evidence: extractedUpiIds.join(', '),
    });
  }

  // --- LAYER 2: URGENCY, COERCION & UNSOLICITED PATTERNS ---
  const urgencyMatch = text.match(
    /(within\s*\d+\s*(min|mins|minutes|hr|hrs|hours)|today\s*only|urgent|immediately|slot\s*will\s*be\s*(cancelled|forfeited|revoked)|last\s*chance|before\s*\d+\s*(pm|am))/i
  );
  if (urgencyMatch) {
    signals.push({
      id: 'urg-artificial-deadline',
      layer: 'URGENCY_COERCION',
      title: 'Artificial Deadline / Urgency Pressure',
      detail: 'High-pressure countdowns are used to stop students from checking with their placement cell.',
      weight: 20,
      evidence: urgencyMatch[0],
    });
  }

  const noInterviewMatch = text.match(
    /(direct\s*selection|no\s*interview|guaranteed\s*(job|internship|placement)|earn\s*(rs\.?|₹)?\s*\d[\d,]*\s*(\/|per)\s*(day|week)|part[-\s]?time\s*task)/i
  );
  if (noInterviewMatch) {
    signals.push({
      id: 'urg-too-good',
      layer: 'URGENCY_COERCION',
      title: 'Unrealistic Selection / Task-Fraud Bait',
      detail: 'Direct selection without interviews or high daily task payouts match MHA-flagged job-scam scripts.',
      weight: 22,
      evidence: noInterviewMatch[0],
    });
  }

  if (/(whatsapp|telegram)/i.test(lower) && /(hr|onboarding|interview|confirm|join)/i.test(lower)) {
    signals.push({
      id: 'urg-chat-only',
      layer: 'URGENCY_COERCION',
      title: 'Unofficial WhatsApp / Telegram Onboarding',
      detail: 'Moving hiring conversations off corporate email onto WhatsApp/Telegram weakens auditability.',
      weight: 18,
      evidence: 'WhatsApp/Telegram onboarding channel',
    });
  }

  // --- LAYER 3: DOMAIN, EMAIL & BRAND IMPERSONATION ---
  const mentionedBrands = IMPERSONATED_BRANDS.filter((brand) =>
    new RegExp(`\\b${brand}\\b`, 'i').test(lower),
  );

  const emailSet = new Set<string>();
  if (senderEmail) emailSet.add(senderEmail);
  for (const email of text.match(EMAIL_REGEX) ?? []) {
    emailSet.add(email.toLowerCase());
  }
  const freeWebmailEmails = Array.from(emailSet).filter((email) =>
    FREE_WEBMAIL_DOMAINS.includes(email.slice(email.lastIndexOf('@') + 1)),
  );

  if (freeWebmailEmails.length > 0) {
    const domains = Array.from(
      new Set(freeWebmailEmails.map((email) => email.slice(email.lastIndexOf('@') + 1))),
    );
    signals.push({
      id: 'dom-free-webmail',
      layer: 'DOMAIN_IDENTITY',
      title: mentionedBrands.length > 0
        ? `Brand Impersonation via Free Webmail (${mentionedBrands.map((brand) => brand.toUpperCase()).join(', ')})`
        : 'Recruiter Using Free Personal Email',
      detail: `Sender or offer text uses free webmail domain${domains.length === 1 ? '' : 's'}: ${domains.join(', ')}.`,
      weight: mentionedBrands.length > 0 ? 24 : 20,
      evidence: freeWebmailEmails.join(', '),
    });
  }

  const urlsByHost = new Map<string, string[]>();
  for (const url of extractedUrls) {
    const host = getHostname(url);
    if (!host) continue;
    const hostUrls = urlsByHost.get(host) ?? [];
    hostUrls.push(url);
    urlsByHost.set(host, hostUrls);
  }

  for (const [host, hostUrls] of urlsByHost) {

    if (isPrivateOrLocalHost(host)) {
      signals.push({
        id: `dom-ssrf-blocked-${host}`,
        layer: 'DOMAIN_IDENTITY',
        title: 'Blocked Private or Local Destination',
        detail: `Destination "${host}" is private, local, or otherwise blocked from network inspection.`,
        weight: 40,
        evidence: hostUrls[0],
      });
    }

    if (SHORTENER_DOMAINS.some((s) => host === s || host.endsWith(`.${s}`))) {
      signals.push({
        id: `dom-shortener-${host}`,
        layer: 'DOMAIN_IDENTITY',
        title: 'Obfuscated URL Shortener',
        detail: `Shortened link (${host}) hides the real destination domain from inspection.`,
        weight: 16,
        evidence: hostUrls[0],
      });
    }

    if (HIGH_RISK_TLDS.some((tld) => host.endsWith(tld))) {
      signals.push({
        id: `dom-tld-${host}`,
        layer: 'DOMAIN_IDENTITY',
        title: 'High-Risk / Disposable Domain TLD',
        detail: `Domain "${host}" uses a low-cost TLD commonly abused in phishing kits.`,
        weight: 20,
        evidence: host,
      });
    }

    const insecureUrl = hostUrls.find((url) => /^http:\/\//i.test(url));
    if (insecureUrl) {
      signals.push({
        id: `dom-insecure-http-${host}`,
        layer: 'DOMAIN_IDENTITY',
        title: 'Unencrypted HTTP Link',
        detail: 'Offer portal lacks HTTPS encryption—unsafe for identity documents or payments.',
        weight: 8,
        evidence: insecureUrl,
      });
    }

    const lookalikeBrands = mentionedBrands.filter((brand) => {
      const isOfficialBrandDomain =
        host === `${brand}.com` ||
        host.endsWith(`.${brand}.com`) ||
        host === `${brand}.in` ||
        host.endsWith(`.${brand}.in`);
      return host.includes(brand) && !isOfficialBrandDomain;
    });
    if (lookalikeBrands.length > 0) {
      signals.push({
        id: `dom-lookalike-${host}`,
        layer: 'DOMAIN_IDENTITY',
        title: `Lookalike Domain Spoofing ${lookalikeBrands.map((brand) => brand.toUpperCase()).join(', ')}`,
        detail: `Host "${host}" embeds brand names without belonging to their official corporate root domains.`,
        weight: 36,
        evidence: host,
      });
    }
  }

  // --- LAYER 4: QUISHING / QR CODE ANALYSIS (FZ-1) ---
  if (qrDecoded) {
    if (qrDecoded.isUpiIntent) {
      signals.push({
        id: 'qr-upi-quishing',
        layer: 'QUISHING_QR',
        title: 'Quishing Alert: QR Triggers Outgoing UPI Payment',
        detail: `Scanning this QR initiates a payment${qrDecoded.upiAmount ? ` of ₹${qrDecoded.upiAmount}` : ''} to ${qrDecoded.upiVpa ?? 'an external VPA'}. You NEVER scan a QR code to receive a stipend or verify an offer.`,
        weight: 50,
        evidence: qrDecoded.rawPayload.slice(0, 90),
      });
    } else if (qrDecoded.extractedUrls.length > 0) {
      const qrHost = getHostname(qrDecoded.extractedUrls[0]);
      if (qrHost && /^\d{1,3}(\.\d{1,3}){3}$/.test(qrHost)) {
        signals.push({
          id: 'qr-ip-literal',
          layer: 'QUISHING_QR',
          title: 'Quishing Alert: QR Points to Raw IP Address',
          detail: `QR code redirects directly to raw IP "${qrHost}" instead of a verifiable company domain.`,
          weight: 40,
          evidence: qrDecoded.extractedUrls[0],
        });
      } else {
        signals.push({
          id: 'qr-external-redirect',
          layer: 'QUISHING_QR',
          title: 'QR Code Redirects to External Web Portal',
          detail: `Decoded QR destination (${qrHost ?? qrDecoded.extractedUrls[0]}) inspected against phishing rules.`,
          weight: 12,
          evidence: qrDecoded.extractedUrls[0],
        });
      }
    }
  }

  const categoryTotals = signals.reduce<Record<MatchedSignal['layer'], number>>(
    (totals, signal) => {
      totals[signal.layer] += signal.weight;
      return totals;
    },
    {
      PAYMENT_TRAP: 0,
      URGENCY_COERCION: 0,
      DOMAIN_IDENTITY: 0,
      QUISHING_QR: 0,
    },
  );
  const cappedCategoryScore = (Object.keys(categoryTotals) as MatchedSignal['layer'][])
    .reduce((sum, layer) => sum + Math.min(categoryTotals[layer], CATEGORY_CAPS[layer]), 0);

  const hasSeverePayment = signals.some((signal) => signal.layer === 'PAYMENT_TRAP');
  const hasSevereQuishing = signals.some((signal) =>
    signal.id === 'qr-upi-quishing' || signal.id === 'qr-ip-literal'
  );
  const hasMaliciousLookalike = signals.some((signal) => signal.id.startsWith('dom-lookalike-'));
  const hasBlockedDestination = signals.some((signal) => signal.id.startsWith('dom-ssrf-blocked-'));
  const severeSignalCount = signals.filter((signal) =>
    signal.layer === 'PAYMENT_TRAP'
    || signal.id === 'qr-upi-quishing'
    || signal.id === 'qr-ip-literal'
    || signal.id.startsWith('dom-lookalike-')
    || signal.id.startsWith('dom-ssrf-blocked-')
  ).length;
  const hasSevereStack = severeSignalCount > 0 || signals.length >= 4;

  const rawScore = Math.min(
    100,
    hasSeverePayment || hasSevereQuishing || hasMaliciousLookalike || hasBlockedDestination || hasSevereStack
      ? Math.max(cappedCategoryScore, 75)
      : cappedCategoryScore,
  );
  const score = rawScore;
  const riskLevel: RiskLevel = score >= 60 ? 'HIGH' : score >= 40 ? 'MEDIUM' : 'LOW';

  const normalizedForHash = [
    lower.replace(/\s+/g, ' '),
    senderEmail,
    extractedUrls.join('|'),
    extractedUpiIds.join('|'),
    qrDecoded?.rawPayload ?? '',
  ].join('::');

  const fingerprint = computeDeterministicFingerprint(normalizedForHash);
  const complaintDraft = buildComplaintDraft(
    score,
    riskLevel,
    signals,
    extractedUrls,
    extractedUpiIds,
    senderEmail || undefined,
    fingerprint
  );

  return {
    score,
    riskLevel,
    signals: signals.sort((a, b) => b.weight - a.weight),
    extractedUrls,
    extractedUpiIds,
    qrDecoded,
    fingerprint,
    scannedAt: new Date().toISOString(),
    vector: qrDecoded ? 'QR_QUISHING' : input.vector,
    complaintDraft,
  };
}