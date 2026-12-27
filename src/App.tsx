import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  LoaderCircle,
  Link2,
  Mail,
  Menu,
  QrCode,
  Search,
  Shield,
  Upload,
  X,
} from 'lucide-react'
import AnomalyFeed from './components/AnomalyFeed'
import RiskGauge from './components/RiskGauge'
import TriagePanel from './components/TriagePanel'
import { analyzeOffer } from './lib/ruleEngine'
import { decodeQrFromImageFile, parseQrPayload } from './lib/qrDecoder'
import { DEMO_PRESETS } from './lib/presets'
import {
  fetchCampusAnomalies,
  inspectUrlViaEdge,
  recordAnonymousScan,
} from './lib/threatApi'
import { isSupabaseConfigured } from './lib/supabaseClient'
import type {
  AnomalyLogEntry,
  DemoPreset,
  QrDecodeResult,
  ScanInput,
  ScanResult,
  SignalLayer,
  ThreatVector,
} from './types/scan'

type AppView = 'scanner' | 'anomalies'
type AnomalySource = 'loading' | 'live' | 'local' | 'error'
type BackendOperation<T> = { value: T } | { error: string }
type UrlInspectionResult = Awaited<ReturnType<typeof inspectUrlViaEdge>>

interface UrlInspectionState {
  url: string
  pending: boolean
  result?: UrlInspectionResult
  error?: string
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'An unexpected backend error occurred.'
}

async function captureBackendOperation<T>(operation: Promise<T>): Promise<BackendOperation<T>> {
  try {
    return { value: await operation }
  } catch (error) {
    return { error: getErrorMessage(error) }
  }
}

const LAYER_ORDER: SignalLayer[] = [
  'PAYMENT_TRAP',
  'URGENCY_COERCION',
  'DOMAIN_IDENTITY',
  'QUISHING_QR',
]

const LAYER_LABELS: Record<SignalLayer, string> = {
  PAYMENT_TRAP: 'Payment trap',
  URGENCY_COERCION: 'Urgency & coercion',
  DOMAIN_IDENTITY: 'Domain & identity',
  QUISHING_QR: 'QR / quishing',
}

const VECTOR_LABELS: Record<ThreatVector, string> = {
  WHATSAPP_TEXT: 'Message analysis',
  QR_QUISHING: 'QR quishing',
  PHISHING_URL: 'Phishing URL',
  EMAIL_OFFER: 'Email offer',
}

function createScanInput(
  preset: DemoPreset,
  qrPayload: string = preset.qrPayload,
): ScanInput {
  return {
    offerText: preset.offerText,
    senderEmail: preset.senderEmail || undefined,
    offerUrl: preset.offerUrl || undefined,
    qrPayload: qrPayload || undefined,
    vector: preset.vector,
  }
}

function signalWeightStyle(weight: number): string {
  if (weight >= 30) return 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#EF4444]'
  if (weight >= 18) return 'border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#F59E0B]'
  return 'border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981]'
}

function App() {
  const initialPreset = DEMO_PRESETS[0]
  const [activeView, setActiveView] = useState<AppView>('scanner')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [selectedPresetId, setSelectedPresetId] = useState(initialPreset.id)
  const [offerText, setOfferText] = useState(initialPreset.offerText)
  const [senderEmail, setSenderEmail] = useState(initialPreset.senderEmail)
  const [offerUrl, setOfferUrl] = useState(initialPreset.offerUrl)
  const [vector, setVector] = useState<ThreatVector>(initialPreset.vector)
  const [qrPayload, setQrPayload] = useState(initialPreset.qrPayload)
  const [qrResult, setQrResult] = useState<QrDecodeResult | null>(() =>
    initialPreset.qrPayload ? parseQrPayload(initialPreset.qrPayload) : null,
  )
  const [result, setResult] = useState<ScanResult>(() =>
    analyzeOffer(createScanInput(initialPreset)),
  )
  const [error, setError] = useState('')
  const [isScanning, setIsScanning] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [isDecoding, setIsDecoding] = useState(false)
  const [campusAnomalies, setCampusAnomalies] = useState<AnomalyLogEntry[]>([])
  const [isLoadingAnomalies, setIsLoadingAnomalies] = useState(true)
  const [anomalyError, setAnomalyError] = useState('')
  const [anomalySource, setAnomalySource] = useState<AnomalySource>('loading')
  const [scanRecordError, setScanRecordError] = useState('')
  const [lastRecordedScan, setLastRecordedScan] = useState<AnomalyLogEntry | null>(null)
  const [urlInspection, setUrlInspection] = useState<UrlInspectionState | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const resultsRef = useRef<HTMLElement | null>(null)
  const scanTimerRef = useRef<number | null>(null)
  const scanRunRef = useRef(0)
  const anomalyRequestRef = useRef(0)

  const refreshAnomalies = useCallback((): Promise<AnomalyLogEntry[] | null> => {
    const requestId = ++anomalyRequestRef.current

    return fetchCampusAnomalies()
      .then((entries) => {
        if (requestId === anomalyRequestRef.current) {
          setCampusAnomalies(entries)
          setAnomalyError('')
          setAnomalySource(isSupabaseConfigured ? 'live' : 'local')
        }
        return entries
      })
      .catch((error: unknown) => {
        if (requestId === anomalyRequestRef.current) {
          setAnomalyError(getErrorMessage(error))
          setAnomalySource('error')
        }
        return null
      })
      .finally(() => {
        if (requestId === anomalyRequestRef.current) setIsLoadingAnomalies(false)
      })
  }, [])

  useEffect(() => {
    void refreshAnomalies()
  }, [refreshAnomalies])

  useEffect(() => {
    const elements = document.querySelectorAll<HTMLElement>('[data-reveal]')
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      elements.forEach((element) => element.classList.add('is-visible'))
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible')
            observer.unobserve(entry.target)
          }
        })
      },
      { threshold: 0.12, rootMargin: '0px 0px -24px 0px' },
    )

    elements.forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [activeView])

  useEffect(
    () => () => {
      if (scanTimerRef.current !== null) window.clearTimeout(scanTimerRef.current)
    },
    [],
  )

  const currentScanInput = (payload = qrPayload): ScanInput => ({
    offerText,
    senderEmail: senderEmail.trim() || undefined,
    offerUrl: offerUrl.trim() || undefined,
    qrPayload: payload.trim() || undefined,
    vector,
  })

  const persistScanResult = async (scanResult: ScanResult, scanId: number) => {
    const url = scanResult.extractedUrls[0]
    setUrlInspection(url ? { url, pending: true } : null)

    const [recordOutcome, inspectionOutcome] = await Promise.all([
      captureBackendOperation(recordAnonymousScan(scanResult)),
      url ? captureBackendOperation(inspectUrlViaEdge(url)) : Promise.resolve(null),
    ])

    if (scanId !== scanRunRef.current) return

    if ('value' in recordOutcome) {
      const savedScan = recordOutcome.value
      setLastRecordedScan(savedScan)
      if (isSupabaseConfigured) {
        setIsLoadingAnomalies(true)
        const fetchedEntries = await refreshAnomalies()
        if (scanId !== scanRunRef.current) return

        if (fetchedEntries) {
          setCampusAnomalies([
            savedScan,
            ...fetchedEntries.filter((entry) => entry.fingerprint !== savedScan.fingerprint),
          ].slice(0, 100))
        } else {
          setCampusAnomalies((entries) => [
            savedScan,
            ...entries.filter((entry) => entry.fingerprint !== savedScan.fingerprint),
          ].slice(0, 100))
        }
      } else {
        setCampusAnomalies((entries) => {
          const existingEntry = entries.find((entry) => entry.fingerprint === savedScan.fingerprint)
          if (!existingEntry) return [savedScan, ...entries].slice(0, 100)

          const hitCount = existingEntry.hitCount + 1
          const status = existingEntry.status === 'REPORTED_1930'
            ? existingEntry.status
            : hitCount >= 3
              ? 'SPIKE_DETECTED'
              : existingEntry.status

          return [
            { ...savedScan, id: existingEntry.id, hitCount, status },
            ...entries.filter((entry) => entry.fingerprint !== savedScan.fingerprint),
          ].slice(0, 100)
        })
      }
    } else {
      setScanRecordError(recordOutcome.error)
    }

    if (url && inspectionOutcome) {
      if ('value' in inspectionOutcome) {
        setUrlInspection({ url, pending: false, result: inspectionOutcome.value })
      } else {
        setUrlInspection({ url, pending: false, error: inspectionOutcome.error })
      }
    }
  }

  const completeScan = (input: ScanInput, scrollToResults = false) => {
    if (scanTimerRef.current !== null) window.clearTimeout(scanTimerRef.current)
    const scanId = ++scanRunRef.current
    const nextResult = analyzeOffer(input)
    setIsScanning(true)
    setError('')
    setScanRecordError('')
    setLastRecordedScan(null)
    setUrlInspection(null)
    scanTimerRef.current = window.setTimeout(() => {
      setResult(nextResult)
      setIsScanning(false)
      scanTimerRef.current = null
      void persistScanResult(nextResult, scanId)
      if (scrollToResults && window.innerWidth < 1280) {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }, 560)
  }

  const runScan = (payload = qrPayload) => {
    if (isScanning) return
    if (!offerText.trim() && !senderEmail.trim() && !offerUrl.trim() && !payload.trim()) {
      setError('Add an offer message, recruiter email, URL, or QR code before scanning.')
      return
    }

    completeScan(currentScanInput(payload), true)
  }

  const choosePreset = (preset: DemoPreset) => {
    setSelectedPresetId(preset.id)
    setOfferText(preset.offerText)
    setSenderEmail(preset.senderEmail)
    setOfferUrl(preset.offerUrl)
    setVector(preset.vector)
    setQrPayload(preset.qrPayload)
    setQrResult(preset.qrPayload ? parseQrPayload(preset.qrPayload) : null)
    completeScan(createScanInput(preset))
  }

  const changeView = (view: AppView) => {
    setActiveView(view)
    setMobileNavOpen(false)
    window.scrollTo({ top: 0, left: 0, behavior: 'smooth' })
  }

  const decodeQrFile = async (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Choose an image file containing a QR code.')
      return
    }

    setIsDecoding(true)
    setError('')
    try {
      const decoded = await decodeQrFromImageFile(file)
      setQrResult(decoded)
      setQrPayload(decoded.rawPayload)
      setSelectedPresetId('')
      completeScan(currentScanInput(decoded.rawPayload), true)
    } catch (decodeError) {
      setError(decodeError instanceof Error ? decodeError.message : 'The QR image could not be decoded.')
    } finally {
      setIsDecoding(false)
    }
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    void decodeQrFile(event.target.files?.[0])
    event.target.value = ''
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragging(false)
    void decodeQrFile(event.dataTransfer.files[0])
  }

  const signalsByLayer = LAYER_ORDER.map((layer) => ({
    layer,
    signals: result.signals.filter((signal) => signal.layer === layer),
  })).filter((group) => group.signals.length > 0)

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100">
      <header className="sticky top-0 z-30 border-b border-[#263247] bg-[#0B0F17]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <a href="#" className="flex items-center gap-3" aria-label="OfferGuard home">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#B8FF2C] text-[#0B0F17]">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-lg font-bold tracking-wide text-white">OfferGuard</span>
              <span className="block text-xs text-slate-400">Before you pay, check the offer.</span>
            </span>
          </a>

          <button
            type="button"
            aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileNavOpen}
            aria-controls="main-navigation"
            onClick={() => setMobileNavOpen((open) => !open)}
            className="rounded-lg border border-[#344156] p-2 text-slate-200 transition hover:border-[#B8FF2C]/50 md:hidden"
          >
            {mobileNavOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>

          <nav
            id="main-navigation"
            className={`${mobileNavOpen ? 'flex' : 'hidden'} w-full flex-col items-stretch gap-2 md:flex md:w-auto md:flex-row md:items-center`}
            aria-label="Main navigation"
          >
            <button
              type="button"
              onClick={() => changeView('scanner')}
              aria-pressed={activeView === 'scanner'}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                activeView === 'scanner'
                  ? 'bg-[#B8FF2C] text-[#0B0F17]'
                  : 'text-slate-300 hover:bg-[#131B2B] hover:text-white'
              }`}
            >
              Offer &amp; QR Scanner
            </button>
            <button
              type="button"
              onClick={() => changeView('anomalies')}
              aria-pressed={activeView === 'anomalies'}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                activeView === 'anomalies'
                  ? 'bg-[#B8FF2C] text-[#0B0F17]'
                  : 'text-slate-300 hover:bg-[#131B2B] hover:text-white'
              }`}
            >
              Campus Anomaly Log
            </button>
            <span className="rounded-full border border-[#344156] px-3 py-1.5 text-[10px] font-medium text-slate-300">
              Risk signals, not a verdict
            </span>
            <span className="rounded-full border border-[#10B981]/30 bg-[#10B981]/5 px-3 py-1.5 text-[10px] font-medium text-[#10B981]">
              {isSupabaseConfigured ? 'Supabase configured · metadata only' : 'Local scan · no upload'}
            </span>
          </nav>
        </div>
      </header>

      {activeView === 'anomalies' ? (
        <div key="anomalies" className="page-enter">
          <AnomalyFeed
            logs={campusAnomalies}
            isLoading={isLoadingAnomalies}
            error={anomalyError}
            source={anomalySource}
            onRefresh={() => {
              setIsLoadingAnomalies(true)
              void refreshAnomalies()
            }}
          />
        </div>
      ) : (
        <main key="scanner" className="page-enter mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <div data-reveal className="mb-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#B8FF2C]">
              INCURSION 2027 · Track Firewall Zero
            </p>
            <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">Offer &amp; QR Scanner</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">
              Check suspicious internship offers, recruiter details, links, and QR payment requests using
              explainable local rules. A flagged signal is a reason to verify, not a verdict.
            </p>
          </div>

          <section data-reveal aria-label="Demo presets" className="mb-5">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Sample scenarios · illustrative only</p>
            <div className="flex flex-wrap gap-2">
              {DEMO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => choosePreset(preset)}
                  aria-pressed={selectedPresetId === preset.id}
                  className={`rounded-lg border px-3 py-2 text-left text-xs transition ${
                    selectedPresetId === preset.id
                      ? 'border-[#B8FF2C]/60 bg-[#B8FF2C]/10 text-[#B8FF2C]'
                      : 'border-[#263247] bg-[#131B2B] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span className="block font-semibold">{preset.label}</span>
                  <span
                    className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[9px] font-bold ${
                      preset.badge === 'HIGH'
                        ? 'bg-[#EF4444]/10 text-[#EF4444]'
                        : preset.badge === 'MEDIUM'
                          ? 'bg-[#F59E0B]/10 text-[#F59E0B]'
                          : 'bg-[#10B981]/10 text-[#10B981]'
                    }`}
                  >
                    {preset.badge} RISK
                  </span>
                </button>
              ))}
            </div>
          </section>

          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(360px,0.95fr)]">
            <section data-reveal className="interactive-card rounded-2xl border border-[#263247] bg-[#131B2B] p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#B8FF2C]" aria-hidden="true" />
                <h2 className="font-semibold text-white">Offer details</h2>
              </div>

              <label htmlFor="offer-text" className="mt-5 block text-xs font-medium text-slate-300">
                Offer message
              </label>
              <textarea
                id="offer-text"
                value={offerText}
                onChange={(event) => {
                  setOfferText(event.target.value)
                  setSelectedPresetId('')
                }}
                rows={7}
                placeholder="Paste the offer message or suspicious chat text..."
                className="mt-2 w-full resize-y rounded-xl border border-[#344156] bg-[#0B0F17] px-3 py-3 text-sm leading-6 text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-[#B8FF2C]/70"
              />

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="recruiter-email" className="flex items-center gap-2 text-xs font-medium text-slate-300">
                    <Mail className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    Recruiter email
                  </label>
                  <input
                    id="recruiter-email"
                    type="email"
                    value={senderEmail}
                    onChange={(event) => {
                      setSenderEmail(event.target.value)
                      setSelectedPresetId('')
                    }}
                    placeholder="name@company.com"
                    className="mt-2 w-full rounded-xl border border-[#344156] bg-[#0B0F17] px-3 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-[#B8FF2C]/70"
                  />
                </div>
                <div>
                  <label htmlFor="offer-url" className="flex items-center gap-2 text-xs font-medium text-slate-300">
                    <Link2 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    Offer URL
                  </label>
                  <input
                    id="offer-url"
                    type="text"
                    value={offerUrl}
                    onChange={(event) => {
                      setOfferUrl(event.target.value)
                      setSelectedPresetId('')
                    }}
                    placeholder="https://careers.example.com"
                    className="mt-2 w-full rounded-xl border border-[#344156] bg-[#0B0F17] px-3 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-[#B8FF2C]/70"
                  />
                </div>
              </div>

              <div
                onDragEnter={(event) => {
                  event.preventDefault()
                  setIsDragging(true)
                }}
                onDragOver={(event) => event.preventDefault()}
                onDragLeave={(event) => {
                  const nextTarget = event.relatedTarget
                  if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
                    setIsDragging(false)
                  }
                }}
                onDrop={handleDrop}
                className={`mt-5 rounded-xl border border-dashed p-4 transition ${
                  isDragging
                    ? 'border-[#B8FF2C] bg-[#B8FF2C]/5'
                    : 'border-[#46556B] bg-[#0B0F17]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <span className="rounded-lg bg-[#B8FF2C]/10 p-2 text-[#B8FF2C]">
                    <QrCode className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-medium text-white">QR code image</h3>
                    <p className="mt-1 text-xs leading-5 text-slate-400">
                      Drop an image here or choose a PNG/JPG to decode its payment or URL payload locally.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isDecoding}
                        className="inline-flex items-center gap-2 rounded-lg border border-[#344156] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-[#B8FF2C]/60 disabled:cursor-wait disabled:opacity-60"
                      >
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        {isDecoding ? 'Decoding…' : 'Choose image'}
                      </button>
                      {qrResult && (
                        <button
                          type="button"
                          onClick={() => {
                            setQrResult(null)
                            setQrPayload('')
                            setSelectedPresetId('')
                            completeScan(currentScanInput(''), true)
                          }}
                          className="inline-flex items-center gap-2 rounded-lg border border-[#344156] px-3 py-2 text-xs text-slate-300 hover:border-slate-500"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          Remove QR
                        </button>
                      )}
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        className="sr-only"
                        aria-label="Choose QR code image"
                      />
                    </div>
                  </div>
                </div>

                {qrResult && (
                  <div className="mt-4 rounded-lg border border-[#263247] bg-[#131B2B] p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
                      <span className="text-xs font-semibold text-[#10B981]">QR decoded</span>
                      <span className="rounded-full border border-[#344156] px-2 py-0.5 text-[10px] text-slate-300">
                        {qrResult.isUpiIntent ? 'UPI payment intent' : 'URL / text payload'}
                      </span>
                    </div>
                    <p className="mt-2 break-all font-mono text-xs leading-5 text-slate-200">
                      {qrResult.rawPayload}
                    </p>
                    {(qrResult.upiVpa || qrResult.upiPayee || qrResult.upiAmount) && (
                      <p className="mt-2 text-xs text-slate-400">
                        {qrResult.upiPayee && <span>Payee: {qrResult.upiPayee} · </span>}
                        {qrResult.upiVpa && <span>UPI: {qrResult.upiVpa} · </span>}
                        {qrResult.upiAmount && <span>Amount: ₹{qrResult.upiAmount}</span>}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {error && (
                <p role="alert" className="mt-3 rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#FCA5A5]">
                  {error}
                </p>
              )}

              <div className="mt-5 flex flex-col justify-between gap-3 border-t border-[#263247] pt-4 sm:flex-row sm:items-center">
                <p className="max-w-md text-xs leading-5 text-slate-400">
                  Offer analysis stays in your browser. When configured, only the anonymous fingerprint and threat metadata are saved; the extracted URL is inspected separately.
                </p>
                <button
                  type="button"
                  onClick={() => runScan()}
                  disabled={isScanning}
                  aria-busy={isScanning}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#B8FF2C] px-5 py-3 text-sm font-bold text-[#0B0F17] transition hover:bg-[#c7ff59] disabled:cursor-wait disabled:opacity-75"
                >
                  {isScanning ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Search className="h-4 w-4" aria-hidden="true" />
                  )}
                  {isScanning ? 'Analyzing signals…' : 'Run threat scan'}
                  {!isScanning && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
            </section>

            <section ref={resultsRef} className="scroll-mt-24 space-y-5" aria-label="Scan results">
              {isScanning && (
                <div role="status" className="rounded-xl border border-[#B8FF2C]/30 bg-[#131B2B] p-3">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#B8FF2C]">
                    <span className="scan-status-dot h-2 w-2 rounded-full bg-[#B8FF2C]" />
                    Checking message, link, sender, and QR signals locally…
                  </div>
                  <div className="scan-progress mt-3 h-1 rounded-full bg-[#263247]" />
                </div>
              )}

              <div key={result.scannedAt} className="result-enter space-y-5">
                <RiskGauge score={result.score} riskLevel={result.riskLevel} fingerprint={result.fingerprint} />

              {(lastRecordedScan || scanRecordError) && (
                <p
                  role={scanRecordError ? 'alert' : 'status'}
                  className={`rounded-xl border px-3 py-2 text-xs ${
                    scanRecordError
                      ? 'border-[#EF4444]/30 bg-[#EF4444]/10 text-[#FCA5A5]'
                      : 'border-[#10B981]/30 bg-[#10B981]/5 text-[#10B981]'
                  }`}
                >
                  {scanRecordError
                    ? `Could not record anonymous scan metadata: ${scanRecordError}`
                    : isSupabaseConfigured
                      ? `Anonymous scan metadata recorded · ${lastRecordedScan?.hitCount} campus hit${lastRecordedScan?.hitCount === 1 ? '' : 's'}`
                      : 'Scan metadata remains in local demo state; nothing was uploaded.'}
                </p>
              )}

              {urlInspection && (
                <div
                  role={urlInspection.pending ? 'status' : 'group'}
                  aria-label="URL safety inspection"
                  className="rounded-xl border border-[#263247] bg-[#131B2B] p-3"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                    {urlInspection.pending && <LoaderCircle className="h-3.5 w-3.5 animate-spin text-[#B8FF2C]" aria-hidden="true" />}
                    <span>{urlInspection.pending ? 'Inspecting extracted URL…' : 'Extracted URL inspection'}</span>
                  </div>
                  <p className="mt-2 break-all font-mono text-[11px] leading-5 text-slate-400">{urlInspection.url}</p>
                  {urlInspection.error && (
                    <p className="mt-2 text-xs text-[#FCA5A5]">Inspection request failed: {urlInspection.error}</p>
                  )}
                  {urlInspection.result && (
                    <div className={`mt-2 text-xs ${urlInspection.result.ssrfBlocked ? 'text-[#FCA5A5]' : 'text-slate-300'}`}>
                      <p>
                        {urlInspection.result.ssrfBlocked ? 'Blocked by SSRF protection. ' : ''}
                        {urlInspection.result.note}
                        {urlInspection.result.redirectCount !== undefined
                          ? ` · ${urlInspection.result.redirectCount} redirect${urlInspection.result.redirectCount === 1 ? '' : 's'}`
                          : ''}
                      </p>
                      {urlInspection.result.finalUrl && (
                        <p className="mt-1 break-all font-mono text-[11px] text-slate-400">
                          Final URL: {urlInspection.result.finalUrl}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="interactive-card rounded-2xl border border-[#263247] bg-[#131B2B] p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-white">Explainable matched signals</h2>
                    <p className="mt-1 text-xs text-slate-400">
                      {VECTOR_LABELS[result.vector]} · {result.signals.length} signal{result.signals.length === 1 ? '' : 's'}
                    </p>
                  </div>
                  <span className="rounded-full border border-[#344156] px-2.5 py-1 text-[10px] text-slate-400">
                    {new Date(result.scannedAt).toLocaleTimeString()}
                  </span>
                </div>

                {signalsByLayer.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-[#10B981]/30 bg-[#10B981]/5 p-4">
                    <p className="text-sm font-medium text-[#10B981]">No common scam signals matched</p>
                    <p className="mt-1 text-xs leading-5 text-slate-400">
                      This is not proof that the offer is safe. Verify the recruiter using an official channel.
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-4">
                    {signalsByLayer.map(({ layer, signals }) => (
                      <div key={layer}>
                        <div className="mb-2 flex items-center gap-2">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#B8FF2C]" />
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                            {LAYER_LABELS[layer]}
                          </h3>
                        </div>
                        <div className="space-y-2">
                          {signals.map((signal) => (
                            <article key={signal.id} className="rounded-xl border border-[#263247] bg-[#0B0F17] p-3">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <h4 className="text-sm font-medium leading-5 text-white">{signal.title}</h4>
                                <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${signalWeightStyle(signal.weight)}`}>
                                  +{signal.weight} weight
                                </span>
                              </div>
                              <p className="mt-1.5 text-xs leading-5 text-slate-400">{signal.detail}</p>
                              {signal.evidence && (
                                <p className="mt-2 break-all rounded-lg border border-[#344156] bg-[#131B2B] px-2.5 py-2 font-mono text-[11px] text-slate-300">
                                  Evidence: {signal.evidence}
                                </p>
                              )}
                            </article>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {(result.extractedUrls.length > 0 || result.extractedUpiIds.length > 0) && (
                  <div className="mt-4 border-t border-[#263247] pt-3">
                    {result.extractedUrls.length > 0 && (
                      <p className="break-all text-xs leading-5 text-slate-400">
                        URLs detected: <span className="text-slate-200">{result.extractedUrls.join(', ')}</span>
                      </p>
                    )}
                    {result.extractedUpiIds.length > 0 && (
                      <p className="mt-1 break-all text-xs leading-5 text-slate-400">
                        UPI IDs detected: <span className="text-slate-200">{result.extractedUpiIds.join(', ')}</span>
                      </p>
                    )}
                  </div>
                )}
              </div>

              <TriagePanel complaintDraft={result.complaintDraft} />
              </div>
            </section>
          </div>

          <footer data-reveal className="mt-8 border-t border-[#263247] pt-4 text-center text-xs leading-5 text-slate-500">
            OfferGuard provides risk signals, not a verdict. Campus entries aggregate anonymous fingerprints and are not moderator-approved reports. Verify independently before acting.
          </footer>
        </main>
      )}
    </div>
  )
}

export default App
