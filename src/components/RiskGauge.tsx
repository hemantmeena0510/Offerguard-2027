import type { CSSProperties } from 'react'
import type { RiskLevel } from '../types/scan'
import { CircleAlert, ShieldCheck } from 'lucide-react'

interface RiskGaugeProps {
  score: number
  riskLevel: RiskLevel
  fingerprint: string
}

const RISK_STYLES: Record<RiskLevel, { color: string; label: string }> = {
  HIGH: { color: '#EF4444', label: 'HIGH RISK' },
  MEDIUM: { color: '#F59E0B', label: 'MEDIUM RISK' },
  LOW: { color: '#10B981', label: 'LOW RISK' },
}

const RISK_GUIDANCE: Record<RiskLevel, { message: string; tone: string }> = {
  HIGH: {
    message: 'Pause before paying or sharing details. Verify through an official company or campus channel.',
    tone: 'high',
  },
  MEDIUM: {
    message: 'Review the highlighted signals and independently verify the recruiter and links before proceeding.',
    tone: 'medium',
  },
  LOW: {
    message: 'Fewer common risk patterns matched, but this scan cannot confirm that an offer is legitimate.',
    tone: 'low',
  },
}

export default function RiskGauge({ score, riskLevel, fingerprint }: RiskGaugeProps) {
  const normalizedScore = Math.min(100, Math.max(0, score))
  const needleRotation = -90 + normalizedScore * 1.8
  const { color, label } = RISK_STYLES[riskLevel]
  const guidance = RISK_GUIDANCE[riskLevel]
  const GuidanceIcon = riskLevel === 'LOW' ? ShieldCheck : CircleAlert
  const gaugeStyle = {
    '--og-risk-score': `${normalizedScore} 100`,
    '--og-risk-angle': `${needleRotation}deg`,
  } as CSSProperties & { '--og-risk-score': string; '--og-risk-angle': string }

  return (
    <section
      aria-label={`Risk score ${normalizedScore} out of 100, ${riskLevel}`}
      className="og-panel p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-og-text">Offer risk score</h2>
        <span
          className="rounded-full border px-2.5 py-1 text-[10px] font-bold tracking-wider"
          style={{ color, borderColor: `${color}80`, backgroundColor: `${color}1A` }}
        >
          {label}
        </span>
      </div>

      <div className="relative mx-auto mt-4 max-w-[260px]">
        <svg
          viewBox="0 0 200 140"
          role="img"
          aria-hidden="true"
          className="w-full overflow-visible"
          style={gaugeStyle}
        >
          <path
            d="M 20 100 A 80 80 0 0 1 180 100"
            pathLength="100"
            fill="none"
            stroke="var(--color-og-line)"
            strokeWidth="14"
            strokeLinecap="round"
          />
          {normalizedScore > 0 && (
            <path
              d="M 20 100 A 80 80 0 0 1 180 100"
              pathLength="100"
              fill="none"
              stroke={color}
              strokeWidth="14"
              strokeLinecap="round"
              strokeDasharray="var(--og-risk-score)"
              className="og-risk-gauge__arc"
            />
          )}
          <g className="og-risk-gauge__needle">
            <line
              x1="100"
              y1="100"
              x2="100"
              y2="20"
              stroke="#F8FAFC"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </g>
          <circle cx="100" cy="100" r="7" fill="var(--color-og-bg)" stroke="#F8FAFC" strokeWidth="3" />
          <text x="20" y="118" fill="var(--color-og-muted)" fontSize="9">0</text>
          <text x="174" y="118" fill="var(--color-og-muted)" fontSize="9">100</text>
        </svg>
        <div className="absolute inset-x-0 bottom-1 text-center">
          <span className="text-3xl font-bold tabular-nums text-white transition-colors duration-300">{normalizedScore}</span>
          <span className="text-xs text-og-muted">{' / 100'}</span>
        </div>
      </div>

      <div className={`og-risk-guidance og-risk-guidance--${guidance.tone}`}>
        <GuidanceIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>{guidance.message}</p>
      </div>

      <p className="mt-2 text-[10px] leading-4 text-og-dim">
        Scores are capped per threat layer to prevent single-category inflation.
      </p>

      <div className="mt-3 rounded-lg border border-og-line bg-og-bg px-3 py-2">
        <p className="text-[10px] font-medium uppercase tracking-wider text-og-dim">Scan fingerprint</p>
        <p className="mt-1 break-all font-mono text-xs text-og-green">{fingerprint}</p>
        <p className="mt-1 text-[10px] leading-4 text-og-dim">
          A deterministic content fingerprint used to group repeat scans, not a user identity.
        </p>
      </div>
    </section>
  )
}
