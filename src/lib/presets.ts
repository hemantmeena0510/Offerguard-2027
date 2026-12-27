import type { AnomalyLogEntry, DemoPreset } from '../types/scan';

export const DEMO_PRESETS: DemoPreset[] = [
  {
    id: 'quishing-tcs-qr',
    label: 'Fake TCS QR UPI Quishing',
    badge: 'HIGH',
    vector: 'QR_QUISHING',
    senderEmail: 'tcs.campus.hr2026@gmail.com',
    offerUrl: '',
    qrPayload: 'upi://pay?pa=hr.onboarding99@ybl&pn=TCS%20Verification%20Desk&am=1499&cu=INR',
    offerText:
      'Congratulations! You are shortlisted for TCS Winter Internship 2026 (Stipend Rs. 25,000/month). Direct selection with no interview. Scan the attached QR code and pay Rs. 1,499 refundable onboarding & ID card fee within 2 hours or your slot will be cancelled. Confirm on WhatsApp immediately.',
  },
  {
    id: 'phishing-amazon-url',
    label: 'Fake Amazon Lookalike Portal',
    badge: 'HIGH',
    vector: 'PHISHING_URL',
    senderEmail: 'amazon.recruiting.india@outlook.com',
    offerUrl: 'http://amazon-intern-onboarding.xyz/verify-slot',
    qrPayload: '',
    offerText:
      'Dear Candidate, your Amazon SDE Intern offer is ready. Complete verification at http://amazon-intern-onboarding.xyz/verify-slot and submit a Rs. 2,500 refundable laptop security deposit before 6 PM today via UPI (amazon.desk@okaxis).',
  },
  {
    id: 'telegram-task-scam',
    label: 'Telegram Task Bait',
    badge: 'MEDIUM',
    vector: 'WHATSAPP_TEXT',
    senderEmail: '',
    offerUrl: 'https://bit.ly/wfh-student-earn',
    qrPayload: '',
    offerText:
      'Urgent hiring for college students! Part-time task work from home — earn Rs. 4,500/day by rating apps. Join our Telegram HR channel today only via https://bit.ly/wfh-student-earn.',
  },
  {
    id: 'legit-razorpay-offer',
    label: 'Legit Campus Offer',
    badge: 'LOW',
    vector: 'EMAIL_OFFER',
    senderEmail: 'campus-recruiting@razorpay.com',
    offerUrl: 'https://razorpay.com/jobs',
    qrPayload: '',
    offerText:
      'Hi Rohit, thank you for applying through your IIIT Sonepat Training & Placement Cell. Your Round 1 technical interview for the Summer Software Engineering Intern role is scheduled for Friday at 4:00 PM IST. Please review the role details on our official careers portal.',
  },
];

export const SEED_ANOMALY_LOGS: AnomalyLogEntry[] = [
  {
    id: 'log-1',
    timestamp: '10 mins ago',
    fingerprint: 'OG-8F2A-91C4-3E1B',
    vector: 'QR_QUISHING',
    riskScore: 98,
    riskLevel: 'HIGH',
    campusTag: 'IIIT Sonepat · CSE',
    topSignal: 'QR triggers outgoing UPI payment (₹1,499)',
    hitCount: 7,
    status: 'SPIKE_DETECTED',
  },
  {
    id: 'log-2',
    timestamp: '38 mins ago',
    fingerprint: 'OG-4C19-7B02-A8F0',
    vector: 'PHISHING_URL',
    riskScore: 92,
    riskLevel: 'HIGH',
    campusTag: 'Delhi NCR · Campus Pool',
    topSignal: 'Lookalike domain amazon-intern-onboarding.xyz',
    hitCount: 4,
    status: 'REPORTED_1930',
  },
  {
    id: 'log-3',
    timestamp: '2 hrs ago',
    fingerprint: 'OG-2A77-D41E-550C',
    vector: 'WHATSAPP_TEXT',
    riskScore: 58,
    riskLevel: 'MEDIUM',
    campusTag: 'IIIT Sonepat · Hostel',
    topSignal: 'Shortened bit.ly link + daily task payout bait',
    hitCount: 2,
    status: 'MONITORING',
  },
];git checkout main