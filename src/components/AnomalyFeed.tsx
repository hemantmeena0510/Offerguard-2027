import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Activity,
  CheckCircle2,
  Filter,
  LoaderCircle,
  RefreshCw,
  Send,
  ShieldAlert,
} from 'lucide-react'
import { SEED_ANOMALY_LOGS } from '../lib/presets'
import { fetchCampusAnomalies, recordAnonymousScan } from '../lib/threatApi'
import { isSupabaseConfigured } from '../lib/supabaseClient'
import type { AnomalyLogEntry, ScanResult, ThreatVector } from '../types/scan'

type VectorFilter = 'ALL' | ThreatVector
type FeedState = 'loading' | 'live' | 'sample' | 'error'
type ReportState = 'idle' | 'submitting' | 'saved' | 'error' | 'unavailable'

interface AnomalyFeedProps {
  scanResult: ScanResult | null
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

export default function AnomalyFeed({ scanResult }: AnomalyFeedProps) {
  const [filter, setFilter] = useState<VectorFilter>('ALL')
  const [logs, setLogs] = useState<AnomalyLogEntry[]>(() =>
    isSupabaseConfigured ? [] : [...SEED_ANOMALY_LOGS],
  )
  const [feedState, setFeedState] = useState<FeedState>(
    isSupabaseConfigured ? 'loading' : 'sample',
  )
  const [feedError, setFeedError] = useState('')
  const [reportFeedback, setReportFeedback] = useState<{
    fingerprint: string | null
    state: ReportState
    message: string
  }>({ fingerprint: null, state: 'idle', message: '' })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submittedFingerprint, setSubmittedFingerprint] = useState<string | null>(null)
  const loadRequestRef = useRef(0)

  const loadLogs = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLogs([...SEED_ANOMALY_LOGS])
      setFeedState('sample')
      setFeedError('')
      return
    }

    const requestId = ++loadRequestRef.current
    setFeedState('loading')
    setFeedError('')

    try {
      const entries = await fetchCampusAnomalies()
      if (loadRequestRef.current !== requestId) return
      setLogs(entries)
      setFeedState('live')
    } catch (error) {
      if (loadRequestRef.current !== requestId) return
      setFeedError(error instanceof Error ? error.message : 'Could not load campus anomaly records.')
      setFeedState('error')
    }
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured) return

    let cancelled = false
    const requestId = ++loadRequestRef.current
    const loadInitialLogs = async () => {
      try {
        const entries = await fetchCampusAnomalies()
        if (cancelled || loadRequestRef.current !== requestId) return
        setLogs(entries)
        setFeedState('live')
      } catch (error) {
        if (cancelled || loadRequestRef.current !== requestId) return
        setFeedError(error instanceof Error ? error.message : 'Could not load campus anomaly records.')
        setFeedState('error')
      }
    }

    void loadInitialLogs()
    return () => {
      cancelled = true
      loadRequestRef.current += 1
    }
  }, [])

  const reportFeedbackIsCurrent =
    reportFeedback.fingerprint === (scanResult?.fingerprint ?? null)
  const reportState = reportFeedbackIsCurrent ? reportFeedback.state : 'idle'
  const reportMessage = reportFeedbackIsCurrent ? reportFeedback.message : ''
  const updateReportFeedback = (state: ReportState, message: string, fingerprint = scanResult?.fingerprint ?? null) => {
    setReportFeedback({ fingerprint, state, message })
  }

  const sharePattern = async () => {
    if (isSubmitting) return
    if (!isSupabaseConfigured) {
      updateReportFeedback('unavailable', 'Campus reporting is unavailable because this build has no configured Supabase backend.')
      return
    }
    if (!scanResult) {
      updateReportFeedback('error', 'Run a scan using your own inputs before sharing a pattern.')
      return
    }
    if (submittedFingerprint === scanResult.fingerprint) {
      updateReportFeedback('saved', 'This scan was already shared during this session.')
      return
    }

    updateReportFeedback('submitting', '')
    setIsSubmitting(true)

    try {
      const entry = await recordAnonymousScan(scanResult)
      loadRequestRef.current += 1
      setLogs((currentLogs) => [
        entry,
        ...currentLogs.filter((log) => log.fingerprint !== entry.fingerprint),
      ])
      setFeedState('live')
      setFeedError('')
      setSubmittedFingerprint(entry.fingerprint)
      updateReportFeedback(
        'saved',
        `Backend confirmed the aggregate update: ${entry.hitCount} matching hit${entry.hitCount === 1 ? '' : 's'} · ${entry.status}. This is not a formal cybercrime report or moderator approval.`,
        entry.fingerprint,
      )
    } catch (error) {
      updateReportFeedback(
        'error',
        error instanceof Error ? `The pattern was not recorded: ${error.message}` : 'The pattern could not be recorded.',
        scanResult.fingerprint,
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const visibleLogs = filter === 'ALL' ? logs : logs.filter((entry) => entry.vector === filter)
  const alreadySubmitted =
    scanResult !== null && submittedFingerprint === scanResult.fingerprint
  const canShare = isSupabaseConfigured && scanResult !== null && !alreadySubmitted
  const sourceLabel = {
    loading: 'Connecting to campus backend',
    live: 'Live campus aggregate',
    sample: 'Illustrative entries · backend disconnected',
    error: 'Campus feed unavailable',
  }[feedState]
  const sourceStyle = {
    loading: 'border-og-line-strong bg-og-bg text-og-muted',
    live: 'border-[#10B981]/30 bg-[#10B981]/5 text-[#10B981]',
    sample: 'border-[#F59E0B]/30 bg-[#F59E0B]/5 text-[#F59E0B]',
    error: 'border-[#EF4444]/30 bg-[#EF4444]/5 text-[#FCA5A5]',
  }[feedState]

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
        <div className={`flex items-center gap-2 rounded-full border px-3 py-2 text-xs ${sourceStyle}`}>
          <span className="h-2 w-2 rounded-full bg-current" />
          {sourceLabel}
        </div>
      </div>

      <div data-reveal className="og-panel mt-6 p-4 sm:p-5">
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-og-line-strong bg-og-bg p-3">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-og-muted" aria-hidden="true" />
          <p className="text-xs leading-5 text-og-muted">
            {feedState === 'sample'
              ? 'These local examples are illustrative only—not community reports. Fingerprints are local correlation IDs, not keyed HMACs.'
              : 'Stored statuses are shown as returned by the backend. A status does not imply that OfferGuard or a moderator verified the underlying offer.'}
          </p>
        </div>

        {feedState === 'error' && (
          <p role="alert" className="mb-4 rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#FCA5A5]">
            {feedError} No sample records are being shown as a live-data fallback.
          </p>
        )}

        <div className="mb-5 rounded-xl border border-og-line bg-og-bg p-4 sm:p-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2">
                <Send className="h-4 w-4 text-og-green" aria-hidden="true" />
                <h2 className="font-semibold text-white">Share a scan pattern</h2>
              </div>
              <p className="mt-2 text-xs leading-5 text-og-muted">
                With your consent, the campus backend receives the local fingerprint, vector, score, top signal, and
                default campus pool tag—not the offer text, email, full URL, or QR payload.
              </p>
              <p className="mt-2 text-xs leading-5 text-og-dim">
                The fingerprint is not a keyed HMAC; identical normalized scans may be linked. This updates an
                aggregate only—it does not file a cybercrime complaint.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void sharePattern()}
              disabled={!canShare || isSubmitting}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-og-green px-4 py-2.5 text-sm font-bold text-og-bg transition hover:bg-og-green-bright disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : reportState === 'saved' ? (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              {isSubmitting
                ? 'Sharing summary…'
                : alreadySubmitted
                  ? 'Already shared this scan'
                  : 'Share scan summary'}
            </button>
          </div>
          {!isSupabaseConfigured && (
            <p className="mt-3 text-xs text-[#F59E0B]">
              Reporting is unavailable until a Supabase project is configured and the campus-log migration is applied.
            </p>
          )}
          {!scanResult && (
            <p className="mt-3 text-xs text-og-muted">
              Run a local scan with your own inputs first. Illustrative demo presets cannot be shared.
            </p>
          )}
          {reportMessage && (
            <p
              role={reportState === 'error' || reportState === 'unavailable' ? 'alert' : 'status'}
              className={`mt-3 rounded-lg border px-3 py-2 text-xs leading-5 ${
                reportState === 'error' || reportState === 'unavailable'
                  ? 'border-[#EF4444]/30 bg-[#EF4444]/10 text-[#FCA5A5]'
                  : 'border-[#10B981]/30 bg-[#10B981]/5 text-[#6EE7B7]'
              }`}
            >
              {reportMessage}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-og-muted">
            <Filter className="h-3.5 w-3.5" aria-hidden="true" />
            Filter by threat vector
          </div>
          {isSupabaseConfigured && (
            <button
              type="button"
              onClick={() => void loadLogs()}
              disabled={feedState === 'loading'}
              className="inline-flex items-center gap-2 rounded-lg border border-og-line-strong px-3 py-1.5 text-xs font-medium text-og-text transition hover:border-og-green/50 disabled:cursor-wait disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5${feedState === 'loading' ? ' animate-spin' : ''}`} aria-hidden="true" />
              Refresh feed
            </button>
          )}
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

        <div className="mt-5 space-y-3" aria-busy={feedState === 'loading'}>
          {feedState === 'loading' ? (
            <div role="status" className="flex items-center justify-center gap-2 rounded-xl border border-og-line p-8 text-sm text-og-muted">
              <LoaderCircle className="h-4 w-4 animate-spin text-og-green" aria-hidden="true" />
              Loading campus records…
            </div>
          ) : feedState === 'error' ? (
            <div className="rounded-xl border border-dashed border-og-line-strong p-8 text-center text-sm text-og-muted">
              Live records could not be loaded.
            </div>
          ) : visibleLogs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-og-line-strong p-8 text-center text-sm text-og-muted">
              {feedState === 'sample'
                ? 'No illustrative entries for this vector.'
                : 'No campus pattern records have been returned for this vector.'}
            </div>
          ) : (
            visibleLogs.map((entry) => (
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
                    <span className={`rounded-full border px-2.5 py-1.5 text-[10px] font-bold ${STATUS_STYLES[entry.status]}`}>
                      {entry.status}
                    </span>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </section>
  )
}
