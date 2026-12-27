import { useState } from 'react'
import { Check, Copy, ExternalLink, PhoneCall, ShieldAlert } from 'lucide-react'

type TriageTab = 'before' | 'paid' | 'warn'

interface TriagePanelProps {
  complaintDraft: string
}

const TABS: Array<{ id: TriageTab; label: string }> = [
  { id: 'before', label: 'Before You Pay' },
  { id: 'paid', label: 'Already Paid (1930 Emergency)' },
  { id: 'warn', label: 'Warn Your Batch' },
]

export default function TriagePanel({ complaintDraft }: TriagePanelProps) {
  const [activeTab, setActiveTab] = useState<TriageTab>('before')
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
    <section className="rounded-2xl border border-[#263247] bg-[#131B2B] p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="rounded-lg bg-[#B8FF2C]/10 p-2 text-[#B8FF2C]">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-semibold text-white">What should you do next?</h2>
          <p className="mt-1 text-sm text-slate-400">Choose the situation that best matches what happened.</p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label="Incident response steps">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
              activeTab === tab.id
                ? 'border-[#B8FF2C]/50 bg-[#B8FF2C]/10 text-[#B8FF2C]'
                : 'border-[#344156] text-slate-300 hover:border-slate-500'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="mt-4 rounded-xl border border-[#263247] bg-[#0B0F17] p-4">
        {activeTab === 'before' && (
          <div>
            <h3 className="font-medium text-white">Pause and verify independently</h3>
            <ul className="mt-3 list-inside list-disc space-y-2 text-sm leading-6 text-slate-300">
              <li>Do not pay a registration, onboarding, verification, or refundable fee.</li>
              <li>Contact the company through its official careers site or your placement cell.</li>
              <li>Do not use links or phone numbers supplied only in the suspicious message.</li>
              <li>Keep the message and sender details if you decide to report it.</li>
            </ul>
          </div>
        )}
        {activeTab === 'paid' && (
          <div>
            <h3 className="font-medium text-[#EF4444]">Act immediately if money was sent</h3>
            <ol className="mt-3 list-inside list-decimal space-y-2 text-sm leading-6 text-slate-300">
              <li>Call India’s cyber-fraud helpline at 1930 as soon as possible.</li>
              <li>Contact your bank or UPI provider and ask them to report/freeze the transaction.</li>
              <li>Save the UTR, transaction receipt, messages, QR payload, and sender details.</li>
              <li>Submit a report at the National Cyber Crime Reporting Portal.</li>
            </ol>
            <div className="mt-4 flex flex-wrap gap-2">
              <a
                href="tel:1930"
                className="inline-flex items-center gap-2 rounded-lg bg-[#EF4444] px-3 py-2 text-sm font-semibold text-white hover:bg-red-500"
              >
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
                Call 1930
              </a>
              <a
                href="https://cybercrime.gov.in"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-lg border border-[#344156] px-3 py-2 text-sm font-semibold text-slate-200 hover:border-slate-500"
              >
                Open cybercrime.gov.in
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        )}
        {activeTab === 'warn' && (
          <div>
            <h3 className="font-medium text-white">Warn classmates without forwarding sensitive details</h3>
            <p className="mt-3 rounded-lg border border-[#344156] bg-[#131B2B] p-3 text-sm leading-6 text-slate-300">
              “Heads up: a suspicious internship message/QR is circulating. Don’t pay fees or scan payment
              QR codes to receive an offer. Verify through the official company careers page or placement
              cell, and report suspected fraud to 1930/cybercrime.gov.in.”
            </p>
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
        {copyError && <p role="alert" className="mt-2 text-xs text-[#EF4444]">{copyError}</p>}
      </div>
    </section>
  )
}
