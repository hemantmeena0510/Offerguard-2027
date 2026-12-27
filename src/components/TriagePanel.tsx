import { useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  Banknote,
  Check,
  CircleAlert,
  Copy,
  ExternalLink,
  KeyRound,
  MessageSquare,
  PhoneCall,
  ShieldAlert,
} from 'lucide-react'

type TriageTab = 'money' | 'details' | 'nothing'

interface TriagePanelProps {
  complaintDraft: string
}

const TABS: Array<{ id: TriageTab; label: string; icon: LucideIcon }> = [
  { id: 'money', label: 'Money sent', icon: Banknote },
  { id: 'details', label: 'Details exposed', icon: KeyRound },
  { id: 'nothing', label: 'Nothing shared', icon: MessageSquare },
]

export default function TriagePanel({ complaintDraft }: TriagePanelProps) {
  const [activeTab, setActiveTab] = useState<TriageTab>('money')
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState('')

  const copyComplaint = async () => {
    try {
      await navigator.clipboard.writeText(complaintDraft)
      setCopied(true)
      setCopyError('')
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
      setCopyError('Clipboard access failed. Select and copy the complaint text manually.')
    }
  }

  return (
    <section data-reveal className="rounded-2xl border border-[#263247] bg-[#131B2B] p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="rounded-lg bg-[#B8FF2C]/10 p-2 text-[#B8FF2C]">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-semibold text-white">Choose your next step</h2>
          <p className="mt-1 text-sm text-slate-400">
            If you are unsure, pause and verify the recruiter through an official channel before paying or sharing details.
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label="Incident response scenarios">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            id={`triage-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            aria-controls="triage-panel"
            onClick={() => setActiveTab(id)}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${
              activeTab === id
                ? 'border-[#B8FF2C]/50 bg-[#B8FF2C]/10 text-[#B8FF2C]'
                : 'border-[#344156] text-slate-300 hover:border-slate-500'
            }`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      <div
        id="triage-panel"
        role="tabpanel"
        aria-labelledby={`triage-tab-${activeTab}`}
        className="mt-4 rounded-xl border border-[#263247] bg-[#0B0F17] p-4"
      >
        {activeTab === 'money' && (
          <div className="page-enter">
            <h3 className="flex items-center gap-2 font-medium text-[#EF4444]">
              <CircleAlert className="h-4 w-4" aria-hidden="true" />
              MONEY SENT
            </h3>
            <ol className="mt-3 list-inside list-decimal space-y-2 text-sm leading-6 text-slate-300">
              <li>Call India’s cyber-fraud helpline at 1930 as soon as possible.</li>
              <li>Contact your bank or UPI provider and ask them to report the transaction.</li>
              <li>Save the UTR, payment receipt, messages, QR payload, and sender details.</li>
              <li>Submit a report yourself at the National Cyber Crime Reporting Portal.</li>
            </ol>
            <div className="mt-4 flex flex-wrap gap-2">
              <a
                href="tel:1930"
                className="inline-flex items-center gap-2 rounded-lg bg-[#EF4444] px-3 py-2 text-sm font-semibold text-white transition hover:bg-red-500"
              >
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
                Call 1930
              </a>
              <a
                href="https://cybercrime.gov.in"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-lg border border-[#344156] px-3 py-2 text-sm font-semibold text-slate-200 transition hover:border-slate-500"
              >
                Open cybercrime.gov.in
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        )}
        {activeTab === 'details' && (
          <div className="page-enter">
            <h3 className="flex items-center gap-2 font-medium text-[#F59E0B]">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              DETAILS EXPOSED
            </h3>
            <ol className="mt-3 list-inside list-decimal space-y-2 text-sm leading-6 text-slate-300">
              <li>Change exposed passwords using the service’s official site or app; enable two-factor authentication.</li>
              <li>If bank, card, or UPI details were shared, contact your bank through its official number.</li>
              <li>Tell your placement cell or campus IT team if a college account or document was involved.</li>
              <li>Keep screenshots and report the incident through cybercrime.gov.in.</li>
            </ol>
            <a
              href="https://cybercrime.gov.in"
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#344156] px-3 py-2 text-sm font-semibold text-slate-200 transition hover:border-slate-500"
            >
              Open cybercrime.gov.in
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        )}
        {activeTab === 'nothing' && (
          <div className="page-enter">
            <h3 className="flex items-center gap-2 font-medium text-[#10B981]">
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              NOTHING SHARED
            </h3>
            <ol className="mt-3 list-inside list-decimal space-y-2 text-sm leading-6 text-slate-300">
              <li>Do not pay or share identity, banking, OTP, or account details.</li>
              <li>Verify the opportunity with the company’s official careers page or your placement cell.</li>
              <li>Block the sender and warn classmates without reposting private information.</li>
              <li>You can submit the copied complaint to the official portal if you want to report it.</li>
            </ol>
          </div>
        )}
      </div>

      <div className="mt-4">
        <button
          type="button"
          onClick={copyComplaint}
          className="inline-flex items-center gap-2 rounded-lg bg-[#B8FF2C] px-4 py-2.5 text-sm font-bold text-[#0B0F17] transition hover:bg-[#c7ff59]"
        >
          {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
          {copied ? 'Copied!' : 'Copy complaint for cybercrime.gov.in'}
        </button>
        <p className="mt-2 text-xs leading-5 text-slate-500">
          Review and submit the complaint yourself; OfferGuard does not file it for you.
        </p>
        {copyError && <p role="alert" className="mt-2 text-xs text-[#EF4444]">{copyError}</p>}
      </div>
    </section>
  )
}
