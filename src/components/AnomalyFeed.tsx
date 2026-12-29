import { useState } from 'react'
import { Activity, Filter, LoaderCircle, RefreshCw, ShieldAlert } from 'lucide-react'
import { riskAwareAnomalyStatus } from '../lib/threatApi'
import type { AnomalyLogEntry, ThreatVector } from '../types/scan'

type VectorFilter = 'ALL' | ThreatVector
type AnomalySource = 'loading' | 'live' | 'local' | 'error'

interface AnomalyFeedProps {
  logs: AnomalyLogEntry[]
  isLoading: boolean
  error: string
  source: AnomalySource
  onRefresh: () => void
}

const FILTERS: Array<{ value: VectorFilter; label: string }> = [
  { value: 'ALL', label: 'All vectors' },
  { value: 'QR_QUISHING', label: 'QR quishing' },
  { value: 'PHISHING_URL', label: 'Phishing URL' },
  { value: 'WHATSAPP_TEXT', label: 'Message scams' },
  { value: 'EMAIL_OFFER', label: 'Email offers' },
]

const VECTOR_LABELS: Record<ThreatVector, string> = {
  QR_QUISHING: 'QR QUISHING',
  PHISHING_URL: 'PHISHING URL',
  WHATSAPP_TEXT: 'MESSAGE SCAM',
  EMAIL_OFFER: 'EMAIL OFFER',
}

const STATUS_STYLES: Record<AnomalyLogEntry['status'], string> = {
  SPIKE_DETECTED: 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#EF4444]',
  REPORTED_1930: 'border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#F59E0B]',
  MONITORING: 'border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981]',
}

const STATUS_LABELS: Record<AnomalyLogEntry['status'], string> = {
  SPIKE_DETECTED: 'Spike detected',
  MONITORING: 'Monitoring',
  REPORTED_1930: 'Reported (1930)',
}

function RiskBadge({ riskLevel }: { riskLevel: AnomalyLogEntry['riskLevel'] }) {
  const color =
    riskLevel === 'HIGH' ? '#EF4444' : riskLevel === 'MEDIUM' ? '#F59E0B' : '#10B981'

  return (
    <span
      className="rounded-full border px-2 py-0.5 text-[10px] font-bold"
      style={{ color, borderColor: `${color}66`, backgroundColor: `${color}14` }}
    >
      {riskLevel}
    </span>
  )
}

function formatTimestamp(timestamp: string): string {
  const date = new Date(timestamp)
  return Number.isNaN(date.getTime()) ? timestamp : date.toLocaleString()
}

export default function AnomalyFeed({
  logs,
  isLoading,
  error,
  source,
  onRefresh,
}: AnomalyFeedProps) {
  const [filter, setFilter] = useState<VectorFilter>('ALL')
  const visibleLogs = filter === 'ALL' ? logs : logs.filter((entry) => entry.vector === filter)
  const sourceLabel: Record<AnomalySource, string> = {
    loading: 'Loading campus signals',
    live: 'Supabase · live campus aggregates',
    local: 'Local demo data · no database sync',
    error: 'Live campus data unavailable',
  }
  const sourceStyle =
    source === 'live'
      ? 'border-[#10B981]/30 bg-[#10B981]/5 text-[#10B981]'
      : source === 'error'
        ? 'border-[#EF4444]/30 bg-[#EF4444]/5 text-[#FCA5A5]'
        : 'border-[#F59E0B]/30 bg-[#F59E0B]/5 text-[#F59E0B]'

  return (
    <section className="page-enter mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div data-reveal className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2 text-og-green">
            <Activity className="h-4 w-4" aria-hidden="true" />
            <p className="text-xs font-semibold uppercase tracking-[0.18em]">Campus signal dashboard</p>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">Campus Threat &amp; Log Anomalies</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-og-muted">
            Repeated fingerprints and hit counts help surface patterns. Live entries are community aggregates,
            not proof that an offer is fraudulent or moderator-approved.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className={`flex items-center gap-2 rounded-full border px-3 py-2 text-xs ${sourceStyle}`}>
            {isLoading ? (
              <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <span className="h-2 w-2 rounded-full bg-current" />
            )}
            {sourceLabel[source]}
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            aria-label="Refresh campus anomaly logs"
            className="rounded-lg border border-og-line-strong p-2 text-og-muted transition hover:border-og-green/50 hover:text-og-green disabled:cursor-wait disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div data-reveal className="og-panel mt-6 p-4 sm:p-5">
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-og-line-strong bg-og-bg p-3">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-og-muted" aria-hidden="true" />
          <div className="text-xs leading-5 text-og-muted">
            {source === 'live' && (
              <p>Live records contain fingerprints and threat metadata only. They are anonymous scan aggregates, not moderator-approved reports.</p>
            )}
            {source === 'local' && (
              <p>Showing seeded examples and scans from this browser session. Configure Supabase to share anonymous scan metadata with the campus pool.</p>
            )}
            {source === 'loading' && <p>Loading campus aggregates. Offer text is never included in the database request.</p>}
            {source === 'error' && <p>Live data could not be loaded. The dashboard is not substituting sample entries for live records.</p>}
            {error && <p role="alert" className="mt-1 text-[#FCA5A5]">{error}</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-og-muted">
            <Filter className="h-3.5 w-3.5" aria-hidden="true" />
            Filter by threat vector
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {FILTERS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={filter === option.value}
              onClick={() => setFilter(option.value)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                filter === option.value
                  ? 'border-og-green/50 bg-og-green/10 text-og-green'
                  : 'border-og-line-strong text-og-muted hover:border-og-line-strong'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="mt-5 space-y-3" aria-busy={isLoading}>
          {isLoading ? (
            <div role="status" className="flex items-center justify-center gap-2 rounded-xl border border-og-line p-8 text-sm text-og-muted">
              <LoaderCircle className="h-4 w-4 animate-spin text-og-green" aria-hidden="true" />
              Loading campus records…
            </div>
          ) : error ? (
            <div role="alert" className="rounded-xl border border-dashed border-og-line-strong p-8 text-center text-sm text-og-muted">
              {error} No sample records are being shown as a live-data fallback.
            </div>
          ) : visibleLogs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-og-line-strong p-8 text-center text-sm text-og-muted">
              {source === 'local'
                ? 'No illustrative entries for this vector.'
                : 'No campus pattern records have been returned for this vector.'}
            </div>
          ) : (
            visibleLogs.map((entry) => {
              const status = riskAwareAnomalyStatus(entry.riskLevel, entry.hitCount, entry.status)

              return (
                <article key={entry.id} className="og-campus-entry interactive-card rounded-xl border border-og-line bg-og-bg p-4">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-og-green">{entry.fingerprint}</span>
                        <RiskBadge riskLevel={entry.riskLevel} />
                        <span className="rounded-full border border-og-line-strong px-2 py-0.5 text-[10px] text-og-muted">
                          {VECTOR_LABELS[entry.vector]}
                        </span>
                      </div>
                      <h2 className="mt-2 font-medium text-white">{entry.topSignal}</h2>
                      <p className="mt-1 text-xs text-og-muted">
                        {entry.campusTag} · {formatTimestamp(entry.timestamp)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <span className="rounded-lg border border-og-line-strong px-2.5 py-1.5 text-xs text-og-muted">
                        {entry.hitCount} {entry.hitCount === 1 ? 'hit' : 'hits'}
                      </span>
                      <span className={`rounded-full border px-2.5 py-1.5 text-[10px] font-bold ${STATUS_STYLES[status]}`}>
                        {STATUS_LABELS[status]}
                      </span>
                    </div>
                  </div>
                </article>
              )
            })
          )}
        </div>
      </div>
    </section>
  )
}
