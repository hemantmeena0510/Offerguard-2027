import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent } from 'react'
import {
  ArrowRight,
  Banknote,
  Building2,
  CheckCircle2,
  Clock3,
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
import OfferSceneArtwork from './components/OfferSceneArtwork'
import RiskGauge from './components/RiskGauge'
import ScannerLens from './components/ScannerLens'
import TriagePanel from './components/TriagePanel'
import offerRadarArtwork from './assets/offer-radar.jpeg'
import { analyzeOffer } from './lib/ruleEngine'
import { decodeQrFromImageFile, parseQrPayload } from './lib/qrDecoder'
import { DEMO_PRESETS } from './lib/presets'
import {
  fetchCampusAnomalies,
  inspectUrlViaEdge,
  recordAnonymousScan,
  riskAwareAnomalyStatus,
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
type StructureTransitionTarget = AppView | 'scanner-input'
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

const LAYER_ICONS: Record<SignalLayer, typeof Banknote> = {
  PAYMENT_TRAP: Banknote,
  URGENCY_COERCION: Clock3,
  DOMAIN_IDENTITY: Building2,
  QUISHING_QR: QrCode,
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
  const [hasResult, setHasResult] = useState(true)
  const [completedInput, setCompletedInput] = useState<ScanInput | null>(null)
  const [error, setError] = useState('')
  const [isScanning, setIsScanning] = useState(false)
  const [isExpansionActive, setIsExpansionActive] = useState(false)
  const [expansionTarget, setExpansionTarget] = useState<StructureTransitionTarget | null>(null)
  const [artworkSequence, setArtworkSequence] = useState(0)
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
  const decodeRunRef = useRef(0)
  const expansionTimerRef = useRef<number | null>(null)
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
      if (expansionTimerRef.current !== null) window.clearTimeout(expansionTimerRef.current)
      scanRunRef.current += 1
      anomalyRequestRef.current += 1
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
    const recordOutcome = await captureBackendOperation(recordAnonymousScan(scanResult))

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
          const status = riskAwareAnomalyStatus(
            savedScan.riskLevel,
            hitCount,
            existingEntry.status,
          )

          return [
            { ...savedScan, id: existingEntry.id, hitCount, status },
            ...entries.filter((entry) => entry.fingerprint !== savedScan.fingerprint),
          ].slice(0, 100)
        })
      }
    } else {
      setScanRecordError(recordOutcome.error)
    }
  }

  const inspectUrlForScan = (url: string, scanId: number) => {
    setUrlInspection({ url, pending: true })
    void captureBackendOperation(inspectUrlViaEdge(url)).then((inspectionOutcome) => {
      if (scanId !== scanRunRef.current) return

      if ('value' in inspectionOutcome) {
        setUrlInspection({ url, pending: false, result: inspectionOutcome.value })
      } else {
        setUrlInspection({ url, pending: false, error: inspectionOutcome.error })
      }
    })
  }

  const completeScan = (input: ScanInput, scrollToResults = false) => {
    if (scanTimerRef.current !== null) window.clearTimeout(scanTimerRef.current)
    const scanId = ++scanRunRef.current
    const nextResult = analyzeOffer(input)
    setArtworkSequence((sequence) => sequence + 1)
    setHasResult(false)
    setIsScanning(true)
    setError('')
    setScanRecordError('')
    setLastRecordedScan(null)
    const url = nextResult.extractedUrls[0]
    if (url) inspectUrlForScan(url, scanId)
    else setUrlInspection(null)
    scanTimerRef.current = window.setTimeout(() => {
      setResult(nextResult)
      setHasResult(true)
      setCompletedInput(input)
      setIsScanning(false)
      scanTimerRef.current = null
      void persistScanResult(nextResult, scanId)
      if (scrollToResults && window.innerWidth < 1280) {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }, 250)
  }

  const runScan = (payload = qrPayload) => {
    if (isScanning || isDecoding) return
    if (!offerText.trim() && !senderEmail.trim() && !offerUrl.trim() && !payload.trim()) {
      setError('Add an offer message, recruiter email, URL, or QR code before scanning.')
      return
    }

    const input = currentScanInput(payload)
    const manualVector: ThreatVector = input.qrPayload
      ? 'QR_QUISHING'
      : input.offerUrl
        ? 'PHISHING_URL'
        : input.senderEmail
          ? 'EMAIL_OFFER'
          : 'WHATSAPP_TEXT'
    completeScan({ ...input, vector: manualVector }, true)
  }

  const resetScan = () => {
    if (scanTimerRef.current !== null) window.clearTimeout(scanTimerRef.current)
    if (expansionTimerRef.current !== null) window.clearTimeout(expansionTimerRef.current)
    scanTimerRef.current = null
    expansionTimerRef.current = null
    scanRunRef.current += 1
    decodeRunRef.current += 1
    anomalyRequestRef.current += 1
    setOfferText('')
    setSenderEmail('')
    setOfferUrl('')
    setVector('WHATSAPP_TEXT')
    setQrPayload('')
    setQrResult(null)
    setSelectedPresetId('')
    setCompletedInput(null)
    setError('')
    setResult(analyzeOffer({ offerText: '', vector: 'WHATSAPP_TEXT' }))
    setHasResult(false)
    setIsScanning(false)
    setIsDecoding(false)
    setIsDragging(false)
    setIsExpansionActive(false)
    setExpansionTarget(null)
    setIsLoadingAnomalies(false)
    setScanRecordError('')
    setLastRecordedScan(null)
    setUrlInspection(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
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

  const focusOfferInput = () => {
    const offerInput = document.getElementById('offer-text')
    offerInput?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    offerInput?.focus({ preventScroll: true })
  }

  const runStructureTransition = (target: StructureTransitionTarget, onComplete: () => void) => {
    setArtworkSequence((sequence) => sequence + 1)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onComplete()
      return
    }

    if (expansionTimerRef.current !== null) window.clearTimeout(expansionTimerRef.current)
    setExpansionTarget(target)
    setIsExpansionActive(true)
    expansionTimerRef.current = window.setTimeout(() => {
      setIsExpansionActive(false)
      setExpansionTarget(null)
      expansionTimerRef.current = null
      onComplete()
    }, 1450)
  }

  const changeView = (view: AppView) => {
    if (isExpansionActive || view === activeView) return

    runStructureTransition(view, () => {
      setActiveView(view)
      setMobileNavOpen(false)
      window.scrollTo({ top: 0, left: 0, behavior: 'smooth' })
    })
  }

  const startScanner = () => {
    if (isExpansionActive) return
    runStructureTransition('scanner-input', focusOfferInput)
  }

  const decodeQrFile = async (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Choose an image file containing a QR code.')
      return
    }

    const decodeId = ++decodeRunRef.current
    setIsDecoding(true)
    setError('')
    try {
      const decoded = await decodeQrFromImageFile(file)
      if (decodeId !== decodeRunRef.current) return
      setQrResult(decoded)
      setQrPayload(decoded.rawPayload)
      setSelectedPresetId('')
      completeScan(currentScanInput(decoded.rawPayload), true)
    } catch (decodeError) {
      if (decodeId !== decodeRunRef.current) return
      setError(decodeError instanceof Error ? decodeError.message : 'The QR image could not be decoded.')
    } finally {
      if (decodeId === decodeRunRef.current) setIsDecoding(false)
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
  const currentInput = currentScanInput()
  const hasCurrentScan =
    completedInput !== null && JSON.stringify(completedInput) === JSON.stringify(currentInput)
  const scannerLensState = isScanning || isDecoding
    ? 'scanning'
    : hasCurrentScan
      ? 'complete'
      : 'ready'
  const scannerStatus = isDecoding
    ? 'READING QR IMAGE'
    : isScanning
      ? 'ANALYZING INPUTS'
      : hasCurrentScan
        ? 'RESULT READY'
        : 'READY TO SCAN'

  return (
    <div className="og-site">
      <header className="og-header sticky top-0 z-30 border-b backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <a href="#" className="flex items-center gap-3" aria-label="OfferGuard home">
            <span className="og-brand-mark grid h-10 w-10 place-items-center rounded-lg">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-lg font-bold tracking-wide text-white">OfferGuard</span>
              <span className="block text-xs text-og-muted">Before you pay, check the offer.</span>
            </span>
          </a>

          <button
            type="button"
            aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileNavOpen}
            aria-controls="main-navigation"
            disabled={isExpansionActive}
            onClick={() => setMobileNavOpen((open) => !open)}
            className="rounded-lg border border-og-line-strong p-2 text-og-text transition hover:border-og-green/50 md:hidden"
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
              disabled={isExpansionActive}
              className={`og-nav-button rounded-lg px-3 py-2 text-sm font-medium transition ${
                activeView === 'scanner'
                  ? ''
                  : 'hover:text-og-text'
              }`}
            >
              Offer &amp; QR Scanner
            </button>
            <button
              type="button"
              onClick={() => changeView('anomalies')}
              aria-pressed={activeView === 'anomalies'}
              disabled={isExpansionActive}
              className={`og-nav-button rounded-lg px-3 py-2 text-sm font-medium transition ${
                activeView === 'anomalies'
                  ? ''
                  : 'hover:text-og-text'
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
        <main key="scanner" className="page-enter mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
          <section data-reveal className="og-hero">
            <div className="og-hero__copy">
              <p className="og-kicker">INCURSION 2027 · Track Firewall Zero</p>
              <h1 className="og-hero__title">
                Before you pay,
                <br />
                <span>check the offer.</span>
              </h1>
              <p className="og-hero__description">
                Take a second look at suspicious internship offers, recruiter details, links, and QR payment
                requests. OfferGuard explains the signals it finds so you can verify before acting.
              </p>
              <div className="og-hero__actions">
                <button
                  type="button"
                  onClick={startScanner}
                  disabled={isExpansionActive}
                  aria-busy={isExpansionActive}
                  className="og-button-primary"
                >
                  {expansionTarget === 'scanner-input' ? 'Opening the scanner…' : 'Start a local check'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => changeView('anomalies')}
                  disabled={isExpansionActive}
                  className="og-button-secondary"
                >
                  {expansionTarget === 'anomalies' ? 'Opening campus log…' : 'Campus Anomaly Log'}
                </button>
              </div>
              <p className="og-hero__privacy">Risk signals, not a verdict · Raw offer text stays in this browser</p>
            </div>

            <div className="og-hero__visual">
              <img
                className="og-hero__radar-art"
                src={offerRadarArtwork}
                alt="OfferGuard radar scanning an internship offer for suspicious signals"
              />
              <div className="og-visual-board">
                <div className="og-visual-board__header">
                  <span>OfferGuard / review inputs</span>
                  <span>01 — 04</span>
                </div>
                <div className="og-visual-board__body">
                  <div className="og-visual-board__inputs">
                    <div className="og-visual-row">
                      <FileText />
                      <span>Offer message</span>
                      <span>MESSAGE</span>
                    </div>
                    <div className="og-visual-row">
                      <Mail />
                      <span>Recruiter details</span>
                      <span>SENDER</span>
                    </div>
                    <div className="og-visual-row">
                      <Link2 />
                      <span>Offer link</span>
                      <span>URL</span>
                    </div>
                    <div className="og-visual-row">
                      <QrCode />
                      <span>Payment QR</span>
                      <span>QR</span>
                    </div>
                  </div>
                  <div className="og-visual-board__stack">
                    <OfferSceneArtwork key={artworkSequence} />
                  </div>
                </div>
                <div className="og-visual-board__footer">
                  <span />
                  <span>Inputs are checked locally</span>
                </div>
              </div>
            </div>
          </section>

          <section data-reveal aria-label="Demo presets" className="mb-5">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-og-muted">Sample scenarios · illustrative only</p>
            <div className="flex flex-wrap gap-2">
              {DEMO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => choosePreset(preset)}
                  disabled={isExpansionActive}
                  aria-pressed={selectedPresetId === preset.id}
                  className={`og-preset-button rounded-lg border px-3 py-2 text-left text-xs transition ${
                    selectedPresetId === preset.id
                      ? 'border-og-green/60 bg-og-green/10 text-og-green'
                      : 'border-og-line bg-og-surface text-og-muted hover:border-og-line-strong'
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

          <div id="offer-check" className="og-workspace grid items-start gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(360px,0.95fr)]">
            <section
              data-reveal
              className="og-panel interactive-card p-4 sm:p-5 lg:sticky lg:top-24 lg:self-start"
              aria-busy={isScanning || isDecoding}
            >
              <div className="og-scanner-intro">
                <ScannerLens state={scannerLensState} />
                <div className="min-w-0">
                  <p className="og-scanner-intro__eyebrow">OFFERGUARD / LOCAL CHECK</p>
                  <h2 className="mt-1 font-semibold text-white">Offer details</h2>
                  <p className="mt-1 text-xs text-og-muted">Message · recruiter · URL · QR payload</p>
                  <p
                    className="og-scanner-status"
                    data-state={scannerLensState}
                    aria-live="polite"
                    aria-atomic="true"
                  >
                    {scannerStatus}
                  </p>
                </div>
              </div>

              <label htmlFor="offer-text" className="mt-5 block text-xs font-medium text-og-muted">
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
                className="og-field mt-2 w-full resize-y rounded-xl border px-3 py-3 text-sm leading-6 text-og-text outline-none transition placeholder:text-og-dim"
              />

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="recruiter-email" className="flex items-center gap-2 text-xs font-medium text-og-muted">
                    <Mail className="h-3.5 w-3.5 text-og-muted" aria-hidden="true" />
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
                    className="og-field mt-2 w-full rounded-xl border px-3 py-2.5 text-sm text-og-text outline-none placeholder:text-og-dim"
                  />
                </div>
                <div>
                  <label htmlFor="offer-url" className="flex items-center gap-2 text-xs font-medium text-og-muted">
                    <Link2 className="h-3.5 w-3.5 text-og-muted" aria-hidden="true" />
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
                    className="og-field mt-2 w-full rounded-xl border px-3 py-2.5 text-sm text-og-text outline-none placeholder:text-og-dim"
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
                    ? 'border-og-green bg-og-green/5'
                    : 'border-og-line-strong bg-og-bg'
                }`}
              >
                <div className="flex items-start gap-3">
                  <span className={`og-qr-visual${isDecoding ? ' is-decoding' : ''}`}>
                    <QrCode className="h-5 w-5" aria-hidden="true" />
                    {isDecoding && <span className="og-qr-visual__beam" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-medium text-white">QR code image</h3>
                    <p className="mt-1 text-xs leading-5 text-og-muted">
                      Drop an image here or choose a PNG/JPG to decode its payment or URL payload locally.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isDecoding}
                        className="inline-flex items-center gap-2 rounded-lg border border-og-line-strong px-3 py-2 text-xs font-semibold text-og-text hover:border-og-green/60 disabled:cursor-wait disabled:opacity-60"
                      >
                        {isDecoding ? (
                          <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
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
                          className="inline-flex items-center gap-2 rounded-lg border border-og-line-strong px-3 py-2 text-xs text-og-muted hover:border-og-line-strong"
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
                  <div className="mt-4 rounded-lg border border-og-line bg-og-surface p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
                      <span className="text-xs font-semibold text-[#10B981]">QR decoded</span>
                      <span className="rounded-full border border-og-line-strong px-2 py-0.5 text-[10px] text-og-muted">
                        {qrResult.isUpiIntent ? 'UPI payment intent' : 'URL / text payload'}
                      </span>
                    </div>
                    <p className="mt-2 break-all font-mono text-xs leading-5 text-og-text">
                      {qrResult.rawPayload}
                    </p>
                    {(qrResult.upiVpa || qrResult.upiPayee || qrResult.upiAmount) && (
                      <p className="mt-2 break-all text-xs text-og-muted">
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

              <div className="mt-5 flex flex-col justify-between gap-3 border-t border-og-line pt-4 sm:flex-row sm:items-center">
                <p className="max-w-md text-xs leading-5 text-og-muted">
                  Offer analysis stays in your browser. When configured, only the anonymous fingerprint and threat metadata are saved; the extracted URL is inspected separately.
                </p>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={resetScan}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-og-line-strong px-3 py-2.5 text-sm font-medium text-og-muted transition hover:text-og-text"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => runScan()}
                    disabled={isScanning || isDecoding}
                    aria-busy={isScanning || isDecoding}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-og-green px-5 py-3 text-sm font-bold text-og-bg transition hover:bg-og-green-bright disabled:cursor-wait disabled:opacity-75"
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
              </div>
            </section>

            <section
              id="scan-results"
              ref={resultsRef}
              className="scroll-mt-24 space-y-5"
              aria-label="Scan results"
              aria-busy={isScanning}
            >
              {hasCurrentScan && hasResult && !isScanning && (
                <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
                  Analysis complete. {result.riskLevel} risk, {result.score} out of 100, with{' '}
                  {result.signals.length} detected signal{result.signals.length === 1 ? '' : 's'}.
                </p>
              )}
              {isScanning && (
                <div aria-hidden="true" className="rounded-xl border border-og-green/30 bg-og-surface p-3">
                  <div className="flex items-center gap-2 text-xs font-medium text-og-green">
                    <span className="scan-status-dot h-2 w-2 rounded-full bg-og-green" />
                    Checking message, link, sender, and QR signals locally…
                  </div>
                  <div className="scan-progress mt-3 h-1 rounded-full bg-og-line" />
                </div>
              )}

              {urlInspection && (
                <div
                  role={urlInspection.pending ? 'status' : 'group'}
                  aria-label="URL safety inspection"
                  className="rounded-xl border border-[#263247] bg-[#131B2B] p-3"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                    {urlInspection.pending && <LoaderCircle className="h-3.5 w-3.5 animate-spin text-[#B8FF2C]" aria-hidden="true" />}
                    <span>
                      {urlInspection.pending
                        ? 'Checking URL safety via Edge Function...'
                        : 'Extracted URL inspection'}
                    </span>
                  </div>
                  <p className="mt-2 break-all font-mono text-[11px] leading-5 text-slate-400">{urlInspection.url}</p>
                  {urlInspection.error && (
                    <p className="mt-2 text-xs text-[#FCA5A5]">Inspection request failed: {urlInspection.error}</p>
                  )}
                  {urlInspection.result && (
                    <div className={`mt-2 text-xs ${
                      urlInspection.result.ssrfBlocked === true
                        ? 'text-[#FCA5A5]'
                        : urlInspection.result.ok
                          ? 'text-slate-300'
                          : 'text-amber-300'
                    }`}>
                      <p>
                        {urlInspection.result.ssrfBlocked === true ? 'Blocked by SSRF protection. ' : ''}
                        {urlInspection.result.ssrfBlocked !== true
                          && !urlInspection.result.ok
                          && 'Inspection unavailable. '}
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

              {!hasResult && !isScanning && (
                <div className="rounded-xl border border-dashed border-og-line-strong bg-og-surface p-6 text-center">
                  <p className="text-sm font-medium text-og-text">Ready for a new check</p>
                  <p className="mt-1 text-xs leading-5 text-og-muted">
                    Add an offer message, recruiter email, URL, or QR code to see scan results here.
                  </p>
                </div>
              )}

              {hasResult && (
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

              <div className="og-panel interactive-card p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-white">Explainable matched signals</h2>
                    <p className="mt-1 text-xs text-og-muted">
                      {VECTOR_LABELS[result.vector]} · {result.signals.length} signal{result.signals.length === 1 ? '' : 's'}
                    </p>
                  </div>
                  <span className="rounded-full border border-og-line-strong px-2.5 py-1 text-[10px] text-og-muted">
                    {new Date(result.scannedAt).toLocaleTimeString()}
                  </span>
                </div>

                {signalsByLayer.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-[#10B981]/30 bg-[#10B981]/5 p-4">
                    <p className="text-sm font-medium text-[#10B981]">No common scam signals matched</p>
                    <p className="mt-1 text-xs leading-5 text-og-muted">
                      This is not proof that the offer is safe. Verify the recruiter using an official channel.
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-4">
                    {signalsByLayer.map(({ layer, signals }) => {
                      const LayerIcon = LAYER_ICONS[layer]

                      return (
                        <div key={layer}>
                          <div className="mb-2 flex items-center gap-2">
                            <span className="og-layer-icon" aria-hidden="true">
                              <LayerIcon />
                            </span>
                            <h3 className="text-xs font-semibold uppercase tracking-wider text-og-muted">
                              {LAYER_LABELS[layer]}
                            </h3>
                          </div>
                          <div className="space-y-2">
                            {signals.map((signal) => (
                              <article key={signal.id} className="og-signal-card rounded-xl border border-og-line bg-og-bg p-3">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <h4 className="text-sm font-medium leading-5 text-white">{signal.title}</h4>
                                  <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${signalWeightStyle(signal.weight)}`}>
                                    +{signal.weight} weight
                                  </span>
                                </div>
                                <p className="mt-1.5 text-xs leading-5 text-og-muted">{signal.detail}</p>
                                {signal.evidence && (
                                  <p className="mt-2 break-all rounded-lg border border-og-line-strong bg-og-surface px-2.5 py-2 font-mono text-[11px] text-og-muted">
                                    Evidence: {signal.evidence}
                                  </p>
                                )}
                              </article>
                            ))}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}

                {(result.extractedUrls.length > 0 || result.extractedUpiIds.length > 0) && (
                  <div className="mt-4 border-t border-og-line pt-3">
                    {result.extractedUrls.length > 0 && (
                      <p className="break-all text-xs leading-5 text-og-muted">
                        URLs detected: <span className="text-og-text">{result.extractedUrls.join(', ')}</span>
                      </p>
                    )}
                    {result.extractedUpiIds.length > 0 && (
                      <p className="mt-1 break-all text-xs leading-5 text-og-muted">
                        UPI IDs detected: <span className="text-og-text">{result.extractedUpiIds.join(', ')}</span>
                      </p>
                    )}
                  </div>
                )}
              </div>

              <TriagePanel complaintDraft={result.complaintDraft} />
              </div>
              )}
            </section>
          </div>

          <footer data-reveal className="mt-8 border-t border-og-line pt-4 text-center text-xs leading-5 text-og-dim">
            OfferGuard provides risk signals, not a verdict. Campus entries aggregate anonymous fingerprints and are not moderator-approved reports. Verify independently before acting.
          </footer>
        </main>
      )}

      {isExpansionActive && (
        <div className="og-expansion-overlay" aria-hidden="true">
          <svg className="og-expansion-svg" viewBox="0 0 1000 650" preserveAspectRatio="none">
            <g className="og-expansion-volume">
              <polygon
                className="og-expansion-face og-expansion-face--top"
                points="500,42 910,160 500,278 90,160"
              />
              <polygon
                className="og-expansion-face og-expansion-face--left"
                points="90,160 500,278 500,590 90,472"
              />
              <polygon
                className="og-expansion-face og-expansion-face--right"
                points="500,278 910,160 910,472 500,590"
              />
              <path
                className="og-expansion-grid"
                d="M295 101 295 219 295 531 M705 101 705 219 705 531 M90 264 500 382 910 264 M90 368 500 486 910 368 M500 42 500 590"
              />
              <path
                className="og-expansion-outline"
                d="M500 42 910 160 910 472 500 590 90 472 90 160 500 42 M90 160 500 278 910 160 M500 278 500 590"
              />
            </g>
            <g className="og-expansion-data">
              <path d="M382 344h236v18H382z" fill="#5be56a" fillOpacity="0.68" />
              <path d="M411 377h178v12H411z" fill="#35c943" fillOpacity="0.46" />
              <path d="M439 402h122v8H439z" fill="#35c943" fillOpacity="0.3" />
            </g>
            <g className="og-expansion-lock">
              <path d="M473 329v-20a27 27 0 0 1 54 0v20" fill="none" stroke="#a0f5a4" strokeWidth="8" />
              <path d="M452 324h96v75h-96z" fill="#111813" fillOpacity="0.94" stroke="#5be56a" strokeWidth="3" />
              <circle cx="500" cy="354" r="9" fill="#8df597" />
              <path d="M500 362v17" stroke="#8df597" strokeLinecap="round" strokeWidth="7" />
            </g>
            <g className="og-expansion-key" fill="none" stroke="#8df597" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="642" cy="337" r="17" strokeWidth="8" />
              <path d="M625 337h-79l-17 17-13-13 17-17h30l15 13" strokeWidth="8" />
            </g>
            <g className="og-expansion-document" strokeLinejoin="round">
              <polygon points="205,202 263,186 304,207 246,224" fill="#111813" stroke="#738275" strokeWidth="2" />
              <path d="m220 204 28-8m-16 18 38-11" fill="none" stroke="#a0ada2" strokeWidth="2" />
              <path d="m263 186 2 14 39 7" fill="#27342b" stroke="#738275" strokeWidth="2" />
            </g>
            <g className="og-expansion-document og-expansion-document--right" strokeLinejoin="round">
              <polygon points="696,204 756,187 797,209 737,226" fill="#111813" stroke="#738275" strokeWidth="2" />
              <path d="m710 206 31-9m-16 18 37-11" fill="none" stroke="#a0ada2" strokeWidth="2" />
              <path d="m756 187 2 14 39 8" fill="#27342b" stroke="#738275" strokeWidth="2" />
            </g>
          </svg>
        </div>
      )}
    </div>
  )
}

export default App
