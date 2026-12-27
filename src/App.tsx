import { useRef, useState } from 'react'
import type { ChangeEvent, DragEvent } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  Link2,
  Mail,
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
import type {
  DemoPreset,
  QrDecodeResult,
  ScanInput,
  ScanResult,
  SignalLayer,
  ThreatVector,
} from './types/scan'

type AppView = 'scanner' | 'anomalies'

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
  const [isDragging, setIsDragging] = useState(false)
  const [isDecoding, setIsDecoding] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const currentScanInput = (payload = qrPayload): ScanInput => ({
    offerText,
    senderEmail: senderEmail.trim() || undefined,
    offerUrl: offerUrl.trim() || undefined,
    qrPayload: payload.trim() || undefined,
    vector,
  })

  const runScan = (payload = qrPayload) => {
    if (!offerText.trim() && !senderEmail.trim() && !offerUrl.trim() && !payload.trim()) {
      setError('Add an offer message, recruiter email, URL, or QR code before scanning.')
      return
    }

    setResult(analyzeOffer(currentScanInput(payload)))
    setError('')
  }

  const choosePreset = (preset: DemoPreset) => {
    setSelectedPresetId(preset.id)
    setOfferText(preset.offerText)
    setSenderEmail(preset.senderEmail)
    setOfferUrl(preset.offerUrl)
    setVector(preset.vector)
    setQrPayload(preset.qrPayload)
    setQrResult(preset.qrPayload ? parseQrPayload(preset.qrPayload) : null)
    setResult(analyzeOffer(createScanInput(preset)))
    setError('')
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
      runScan(decoded.rawPayload)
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
      <header className="border-b border-[#263247] bg-[#0B0F17]/95">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <a href="#" className="flex items-center gap-3" aria-label="OfferGuard home">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#B8FF2C] text-[#0B0F17]">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-lg font-bold tracking-wide text-white">OfferGuard</span>
              <span className="block text-xs text-slate-400">Before you pay, check the offer.</span>
            </span>
          </a>

          <nav className="flex flex-wrap items-center gap-2" aria-label="Main navigation">
            <button
              type="button"
              onClick={() => setActiveView('scanner')}
              aria-current={activeView === 'scanner' ? 'page' : undefined}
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
              onClick={() => setActiveView('anomalies')}
              aria-current={activeView === 'anomalies' ? 'page' : undefined}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                activeView === 'anomalies'
                  ? 'bg-[#B8FF2C] text-[#0B0F17]'
                  : 'text-slate-300 hover:bg-[#131B2B] hover:text-white'
              }`}
            >
              Campus Anomaly Log
            </button>
            <span className="rounded-full border border-[#344156] px-3 py-1.5 text-[10px] font-medium text-slate-300">
              Risk signals, not a verdict · Raw text never stored
            </span>
          </nav>
        </div>
      </header>

      {activeView === 'anomalies' ? (
        <AnomalyFeed />
      ) : (
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <div className="mb-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#B8FF2C]">
              INCURSION 2027 · Track Firewall Zero
            </p>
            <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">Offer &amp; QR Scanner</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">
              Check suspicious internship offers, recruiter details, links, and QR payment requests using
              explainable local rules.
            </p>
          </div>

          <section aria-label="Demo presets" className="mb-5">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Try a demo scenario</p>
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
            <section className="rounded-2xl border border-[#263247] bg-[#131B2B] p-4 sm:p-5">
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
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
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
                <p className="text-xs leading-5 text-slate-400">
                  Local, deterministic scan · Raw text is not uploaded or stored.
                </p>
                <button
                  type="button"
                  onClick={() => runScan()}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#B8FF2C] px-5 py-3 text-sm font-bold text-[#0B0F17] transition hover:bg-[#c7ff59]"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                  Run threat scan
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </section>

            <section className="space-y-5" aria-label="Scan results">
              <RiskGauge score={result.score} riskLevel={result.riskLevel} fingerprint={result.fingerprint} />

              <div className="rounded-2xl border border-[#263247] bg-[#131B2B] p-4 sm:p-5">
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
            </section>
          </div>

          <footer className="mt-8 border-t border-[#263247] pt-4 text-center text-xs text-slate-500">
            OfferGuard provides risk signals, not a verdict. Always verify independently before acting.
          </footer>
        </main>
      )}
    </div>
  )
}

export default App
