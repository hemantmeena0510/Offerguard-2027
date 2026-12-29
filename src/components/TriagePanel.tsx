import { useState } from 'react'
import type { KeyboardEvent } from 'react'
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

function handleTabKeyDown(
  event: KeyboardEvent<HTMLButtonElement>,
  currentTab: TriageTab,
): TriageTab | undefined {
  const currentIndex = TABS.findIndex((tab) => tab.id === currentTab)
  let nextIndex = currentIndex

  if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % TABS.length
  if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + TABS.length) % TABS.length
  if (event.key === 'Home') nextIndex = 0
  if (event.key === 'End') nextIndex = TABS.length - 1

  if (nextIndex === currentIndex) return undefined

  event.preventDefault()
  const nextTab = TABS[nextIndex]
  document.getElementById(`triage-tab-${nextTab.id}`)?.focus()
  return nextTab.id
}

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
    <section className="og-panel p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="rounded-lg bg-og-green/10 p-2 text-og-green">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-semibold text-white">Choose your next step</h2>
          <p className="mt-1 text-sm text-og-muted">
            If you are unsure, pause and verify the recruiter through an official channel before paying or sharing details.
          </p>
        </div>
      </div>

      <div
        className="mt-5 flex flex-wrap gap-2 lg:grid lg:grid-cols-3"
        role="tablist"
        aria-label="Incident response scenarios"
        aria-orientation="horizontal"
      >
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            id={`triage-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            aria-controls="triage-panel"
            tabIndex={activeTab === id ? 0 : -1}
            onClick={() => setActiveTab(id)}
            onKeyDown={(event) => {
              const nextTab = handleTabKeyDown(event, id)
              if (nextTab) setActiveTab(nextTab)
            }}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition lg:min-w-0 lg:justify-center lg:gap-1 lg:whitespace-nowrap lg:px-2 lg:text-[11px] ${
              activeTab === id
                ? 'border-og-green/50 bg-og-green/10 text-og-green'
                : 'border-og-line-strong text-og-muted hover:border-og-line-strong'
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
        className="mt-4 rounded-xl border border-og-line bg-og-bg p-4"
      >
        {activeTab === 'money' && (
          <div key={activeTab} className="triage-content-enter">
            <h3 className="flex items-center gap-2 font-medium text-[#EF4444]">
              <CircleAlert className="h-4 w-4" aria-hidden="true" />
              MONEY SENT
            </h3>
            <ol className="triage-steps mt-3 list-inside list-decimal space-y-2 text-sm leading-6 text-og-muted">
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
                className="inline-flex items-center gap-2 rounded-lg border border-og-line-strong px-3 py-2 text-sm font-semibold text-og-text transition hover:border-og-line-strong"
              >
                Open cybercrime.gov.in
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        )}
        {activeTab === 'details' && (
          <div key={activeTab} className="triage-content-enter">
            <h3 className="flex items-center gap-2 font-medium text-[#F59E0B]">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              DETAILS EXPOSED
            </h3>
            <ol className="triage-steps mt-3 list-inside list-decimal space-y-2 text-sm leading-6 text-og-muted">
              <li>Change exposed passwords using the service’s official site or app; enable two-factor authentication.</li>
              <li>If bank, card, or UPI details were shared, contact your bank through its official number.</li>
              <li>Tell your placement cell or campus IT team if a college account or document was involved.</li>
              <li>Keep screenshots and report the incident through cybercrime.gov.in.</li>
            </ol>
            <a
              href="https://cybercrime.gov.in"
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-og-line-strong px-3 py-2 text-sm font-semibold text-og-text transition hover:border-og-line-strong"
            >
              Open cybercrime.gov.in
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        )}
        {activeTab === 'nothing' && (
          <div key={activeTab} className="triage-content-enter">
            <h3 className="flex items-center gap-2 font-medium text-[#10B981]">
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              NOTHING SHARED
            </h3>
            <ol className="triage-steps mt-3 list-inside list-decimal space-y-2 text-sm leading-6 text-og-muted">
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
          className="inline-flex items-center gap-2 rounded-lg bg-og-green px-4 py-2.5 text-sm font-bold text-og-bg transition hover:bg-og-green-bright"
        >
          {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
          {copied ? 'Copied!' : 'Copy complaint for cybercrime.gov.in'}
        </button>
        <p className="mt-2 text-xs leading-5 text-og-dim">
          Review and submit the complaint yourself; OfferGuard does not file it for you.
        </p>
        {copyError && <p role="alert" className="mt-2 text-xs text-[#EF4444]">{copyError}</p>}
      </div>
    </section>
  )
}
