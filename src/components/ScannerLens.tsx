import { Check, Fingerprint } from 'lucide-react'

export type ScannerLensState = 'ready' | 'scanning' | 'complete'

interface ScannerLensProps {
  state: ScannerLensState
}

export default function ScannerLens({ state }: ScannerLensProps) {
  return (
    <div className="og-scan-lens" data-state={state} aria-hidden="true">
      <span className="og-scan-lens__ring" />
      <span className="og-scan-lens__brackets">
        <span />
        <span />
        <span />
        <span />
      </span>
      <Fingerprint className="og-scan-lens__fingerprint" strokeWidth={1.4} />
      <span className="og-scan-lens__beam" />
      {state === 'complete' && (
        <span className="og-scan-lens__completion">
          <Check className="h-3 w-3" strokeWidth={2.5} />
        </span>
      )}
    </div>
  )
}
