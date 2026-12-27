import { useState } from 'react'
import {
  Search,
  ShieldAlert,
  ShieldCheck,
  Copy,
  Check,
  Flag,
  ArrowRight,
  PhoneCall,
  ExternalLink,
} from 'lucide-react'
import { analyzeOffer } from './lib/ruleEngine'
import type { RiskLevel, ScanResult } from './types/scan'

const SAMPLE_OFFERS = [
  {
    label: 'High-Risk Scam (Deck Sample)',
    text: `Congratulations! You are shortlisted for a Remote Data Entry Internship at Nexora Demo Pvt Ltd. Stipend ₹40,000/mo.\nConfirm your seat: ₹500 registration fee\nPay within 2 hours or the seat is lost.\nChat only on Telegram: @nexora_demo_hr\nSend your ID and bank details to confirm.\nhr@nexora-demo.example`,
  },
  {
    label: 'Brand Impersonation (TCS)',
    text: `Dear Student, TCS Hiring Team has shortlisted you for a WFH Internship. Apply via https://bit.ly/tcs-intern-apply and email resumes to tcs.careers.hr@gmail.com. Pay ₹1,200 refundable security deposit today only.`,
  },
  {
    label: 'Safe Google Form (Low Risk)',
    text: `Hi all, our campus placement cell has shared an internship opening for Summer 2027. Fill out the interest form at https://docs.google.com/forms/d/e/example by Friday 6 PM. No fees required.`,
  },
]

type TriageBranch = 'A' | 'B' | 'C' | null

function RiskGauge({ level }: { level: RiskLevel }) {
  const angle = level === 'LOW' ? -60 : level === 'MEDIUM' ? 0 : 60
  return (
    <svg viewBox="0 0 200 115" className="w-44 h-24 mx-auto">
      <path d="M 20 100 A 80 80 0 0 1 65 28" fill="none" stroke="#2EE6A6" strokeWidth="14" strokeLinecap="round" />
      <path d="M 72 25 A 80 80 0 0 1 128 25" fill="none" stroke="#FFB21A" strokeWidth="14" strokeLinecap="round" />
      <path d="M 135 28 A 80 80 0 0 1 180 100" fill="none" stroke="#FF4A3D" strokeWidth="14" strokeLinecap="round" />
      <g transform={`rotate(${angle} 100 100)`}>
        <line x1="100" y1="100" x2="100" y2="34" stroke="#F2F5EE" strokeWidth="4" strokeLinecap="round" />
      </g>
      <circle cx="100" cy="100" r="7" fill="#070A08" stroke="#F2F5EE" strokeWidth="3" />
    </svg>
  )
}

export default function App() {
  const [input, setInput] = useState(SAMPLE_OFFERS[0].text)
  const [result, setResult] = useState<ScanResult | null>(() =>
    analyzeOffer({
      offerText: SAMPLE_OFFERS[0].text,
      senderEmail: '',
      offerUrl: '',
      qrPayload: '',
      vector: 'WHATSAPP_TEXT',
    }),
  )
  const [showTriage, setShowTriage] = useState(false)
  const [branch, setBranch] = useState<TriageBranch>(null)
  const [copied, setCopied] = useState(false)
  const [reported, setReported] = useState(false)

  const handleScan = () => {
    if (!input.trim()) return
    setResult(
      analyzeOffer({
        offerText: input,
        senderEmail: '',
        offerUrl: '',
        qrPayload: '',
        vector: 'WHATSAPP_TEXT',
      }),
    )
    setShowTriage(false)
    setBranch(null)
    setReported(false)
  }

  const handleCopyComplaint = async () => {
    if (!result) return
    await navigator.clipboard.writeText(result.complaintDraft)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const levelColor =
    result?.riskLevel === 'HIGH'
      ? 'text-[#FF4A3D] border-[#FF4A3D]'
      : result?.riskLevel === 'MEDIUM'
      ? 'text-[#FFB21A] border-[#FFB21A]'
      : 'text-[#2EE6A6] border-[#2EE6A6]'

  const badgeBg =
    result?.riskLevel === 'HIGH'
      ? 'bg-[#FF4A3D] text-[#070A08]'
      : result?.riskLevel === 'MEDIUM'
      ? 'bg-[#FFB21A] text-[#070A08]'
      : 'bg-[#2EE6A6] text-[#070A08]'

  return (
    <div className="min-h-screen bg-[#070A08] text-[#F2F5EE] font-sans selection:bg-[#B8FF2C] selection:text-[#070A08]">
      {/* Top Navbar */}
      <header className="border-b border-[#1E2A20] px-6 py-4 flex items-center justify-between max-w-6xl mx-auto">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#B8FF2C] text-[#070A08] flex items-center justify-center font-black">
            <Search className="w-4 h-4 stroke-[3]" />
          </div>
          <div>
            <h1 className="font-black tracking-wider text-lg leading-none">OFFERGUARD</h1>
            <p className="text-[11px] text-[#9AA696] tracking-widest mt-0.5">RISK SIGNALS, NOT A VERDICT</p>
          </div>
        </div>
        <span className="text-xs font-mono px-3 py-1 rounded-full border border-[#2D3B2F] text-[#B8FF2C]">
          TRACK // FIREWALL ZERO
        </span>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 grid lg:grid-cols-12 gap-6">
        {/* Left Column: Input + Quick Samples */}
        <section className="lg:col-span-6 flex flex-col gap-4">
          <div className="bg-[#101711] border border-[#2A362C] rounded-xl p-5">
            <label className="block text-xs font-mono tracking-widest text-[#B8FF2C] mb-2">
              PASTE OFFER MESSAGE OR LINK
            </label>
            <textarea
              rows={8}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Paste a WhatsApp/Telegram internship message, email, or link..."
              className="w-full bg-[#070A08] border border-[#2D3B2F] focus:border-[#B8FF2C] outline-none rounded-lg p-3.5 text-sm text-[#F2F5EE] placeholder-[#6B7A6D] resize-none"
            />
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[#9AA696]">
                Privacy-first: raw offer text is discarded by default.
              </span>
              <button
                onClick={handleScan}
                className="bg-[#B8FF2C] hover:bg-[#c8ff5a] text-[#070A08] font-bold text-sm px-6 py-2.5 rounded-full flex items-center gap-2 transition cursor-pointer"
              >
                <Search className="w-4 h-4 stroke-[2.5]" />
                SCAN OFFER
              </button>
            </div>
          </div>

          {/* 1-Click Demo Presets */}
          <div className="bg-[#101711] border border-[#2A362C] rounded-xl p-4">
            <p className="text-xs font-mono text-[#9AA696] tracking-wider mb-2.5">TRY DEMO SAMPLES</p>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_OFFERS.map((sample) => (
                <button
                  key={sample.label}
                  onClick={() => {
                    setInput(sample.text)
                    setResult(
                      analyzeOffer({
                        offerText: sample.text,
                        senderEmail: '',
                        offerUrl: '',
                        qrPayload: '',
                        vector: 'WHATSAPP_TEXT',
                      }),
                    )
                    setShowTriage(false)
                    setBranch(null)
                  }}
                  className="text-xs px-3 py-1.5 rounded-lg bg-[#162018] hover:bg-[#1E2C21] border border-[#2D3B2F] text-[#E6ECE0] transition cursor-pointer"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Right Column: Result Gauge + Matched Signals */}
        <section className="lg:col-span-6 flex flex-col gap-4">
          {result && (
            <div className="bg-[#101711] border border-[#2A362C] rounded-xl p-5">
              <div className="flex flex-col sm:flex-row items-center gap-6 pb-5 border-b border-[#1E2A20]">
                <RiskGauge level={result.riskLevel} />
                <div className="text-center sm:text-left">
                  <span className={`inline-block text-xs font-mono font-bold px-3 py-1 rounded-full ${badgeBg}`}>
                    {result.signals.length} SIGNAL{result.signals.length === 1 ? '' : 'S'} MATCHED
                  </span>
                  <h2 className={`text-3xl font-black mt-2 ${levelColor.split(' ')[0]}`}>
                    RESULT: {result.riskLevel}
                  </h2>
                  <p className="text-xs text-[#9AA696] mt-1">
                    Deterministic rules only · Zero LLM hallucination
                  </p>
                </div>
              </div>

              {/* Matched Signals */}
              <div className="mt-4 space-y-2.5">
                {result.signals.length === 0 ? (
                  <div className="flex items-center gap-3 p-3.5 rounded-lg bg-[#0B140E] border border-[#2EE6A6]/40 text-[#2EE6A6] text-sm">
                    <ShieldCheck className="w-5 h-5 shrink-0" />
                    No common scam signals matched. Still verify the recruiter via their official career portal.
                  </div>
                ) : (
                  result.signals.map((sig, idx) => (
                    <div
                      key={sig.id}
                      className="p-3 rounded-lg bg-[#0A0F0B] border-l-4 border-[#FF4A3D] border border-[#2A1D1D]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#F2F5EE]">
                          {idx + 1} · {sig.title}
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#1B241D] text-[#B8FF2C]">
                          {sig.layer}
                        </span>
                      </div>
                      <p className="text-xs text-[#9AA696] mt-1">{sig.detail}</p>
                      {sig.evidence && (
                        <span className="inline-block mt-1.5 text-xs font-mono px-2 py-0.5 rounded bg-[#3B1818] text-[#FF8A80]">
                          Matched: “{sig.evidence}”
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Action CTAs matching Slide 4 */}
              <div className="mt-5 flex flex-wrap gap-2.5">
                {result.riskLevel !== 'LOW' && (
                  <button
                    onClick={() => setShowTriage(true)}
                    className="flex-1 bg-[#FF4A3D] hover:bg-[#ff6257] text-[#070A08] font-bold text-xs py-2.5 px-4 rounded-full flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    TRIAGE NEXT STEPS <ArrowRight className="w-4 h-4" />
                  </button>
                )}
                <button
                  onClick={() => setReported(true)}
                  className="flex-1 border border-[#F2F5EE]/40 hover:border-[#B8FF2C] text-[#F2F5EE] font-bold text-xs py-2.5 px-4 rounded-full flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" />
                  {reported ? 'QUEUED FOR CAMPUS MOD' : 'REPORT TO CAMPUS'}
                </button>
                <button
                  onClick={handleCopyComplaint}
                  className="bg-[#B8FF2C] hover:bg-[#c8ff5a] text-[#070A08] font-bold text-xs py-2.5 px-4 rounded-full flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'COPIED' : 'COPY SUMMARY'}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Full-Width 3-Branch Triage Flow (Slide 6) */}
        {showTriage && (
          <section className="lg:col-span-12 bg-[#101711] border border-[#FF4A3D]/60 rounded-xl p-6">
            <div className="flex items-center gap-2 text-[#FF4A3D] mb-4">
              <ShieldAlert className="w-5 h-5" />
              <h3 className="font-black tracking-wide text-lg">HIGH RISK? START WITH WHAT HAPPENED SO FAR.</h3>
            </div>
            <div className="grid md:grid-cols-3 gap-4">
              {[
                {
                  id: 'A' as const,
                  title: 'MONEY SENT',
                  accent: 'border-[#FF4A3D] text-[#FF4A3D]',
                  steps: [
                    'Call 1930 immediately',
                    'Alert your bank / UPI app',
                    'Save chat & payment proof',
                    'File on cybercrime.gov.in',
                  ],
                },
                {
                  id: 'B' as const,
                  title: 'DETAILS EXPOSED',
                  accent: 'border-[#FFB21A] text-[#FFB21A]',
                  steps: [
                    'Reset & lock exposed accounts',
                    'Notify bank or college IT',
                    'Log report on cybercrime portal',
                  ],
                },
                {
                  id: 'C' as const,
                  title: 'NOTHING SHARED',
                  accent: 'border-[#2EE6A6] text-[#2EE6A6]',
                  steps: [
                    'Block sender & keep chat',
                    'Warn campus via OfferGuard',
                    'Report on portal (optional)',
                  ],
                },
              ].map((card) => (
                <div
                  key={card.id}
                  onClick={() => setBranch(card.id)}
                  className={`p-4 rounded-xl bg-[#0A0F0B] border cursor-pointer transition ${
                    branch === card.id ? card.accent : 'border-[#2A362C] hover:border-[#4A5E4D]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 mb-3">
                    <span className={`font-black text-sm px-2.5 py-0.5 rounded bg-[#162018] ${card.accent}`}>
                      {card.id}
                    </span>
                    <span className={`font-mono text-xs font-bold ${card.accent.split(' ')[1]}`}>
                      {card.title}
                    </span>
                  </div>
                  <ol className="space-y-2 text-sm text-[#E6ECE0] list-decimal list-inside">
                    {card.steps.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ol>
                  {card.id === 'A' && (
                    <div className="mt-4 pt-3 border-t border-[#1E2A20] flex gap-2">
                      <a
                        href="tel:1930"
                        className="text-xs font-bold bg-[#FF4A3D] text-[#070A08] px-3 py-1.5 rounded-lg flex items-center gap-1"
                      >
                        <PhoneCall className="w-3.5 h-3.5" /> Call 1930
                      </a>
                      <a
                        href="https://cybercrime.gov.in"
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-bold border border-[#2D3B2F] text-[#F2F5EE] px-3 py-1.5 rounded-lg flex items-center gap-1"
                      >
                        Portal <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}