export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export type SignalLayer =
  | 'PAYMENT_TRAP'
  | 'URGENCY_COERCION'
  | 'DOMAIN_IDENTITY'
  | 'QUISHING_QR';

export type ThreatVector =
  | 'WHATSAPP_TEXT'
  | 'QR_QUISHING'
  | 'PHISHING_URL'
  | 'EMAIL_OFFER';

export interface MatchedSignal {
  id: string;
  layer: SignalLayer;
  title: string;
  detail: string;
  weight: number;
  evidence?: string;
}

export interface QrDecodeResult {
  rawPayload: string;
  isUpiIntent: boolean;
  upiVpa?: string;
  upiPayee?: string;
  upiAmount?: string;
  extractedUrls: string[];
}

export interface ScanInput {
  offerText: string;
  senderEmail?: string;
  offerUrl?: string;
  qrPayload?: string;
  vector: ThreatVector;
}

export interface ScanResult {
  score: number;
  riskLevel: RiskLevel;
  signals: MatchedSignal[];
  extractedUrls: string[];
  extractedUpiIds: string[];
  qrDecoded: QrDecodeResult | null;
  fingerprint: string;
  scannedAt: string;
  vector: ThreatVector;
  complaintDraft: string;
}

export interface AnomalyLogEntry {
  id: string;
  timestamp: string;
  fingerprint: string;
  vector: ThreatVector;
  riskScore: number;
  riskLevel: RiskLevel;
  campusTag: string;
  topSignal: string;
  hitCount: number;
  status: 'MONITORING' | 'SPIKE_DETECTED' | 'REPORTED_1930';
}

export interface DemoPreset {
  id: string;
  label: string;
  badge: string;
  vector: ThreatVector;
  offerText: string;
  senderEmail: string;
  offerUrl: string;
  qrPayload: string;
}