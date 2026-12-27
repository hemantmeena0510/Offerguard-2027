import type { RiskLevel } from '../types/scan'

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

export default function RiskGauge({ score, riskLevel, fingerprint }: RiskGaugeProps) {
  const normalizedScore = Math.min(100, Math.max(0, score))
  const needleRotation = -90 + normalizedScore * 1.8
  const { color, label } = RISK_STYLES[riskLevel]

  return (
    <section
      aria-label={`Risk score ${normalizedScore} out of 100, ${riskLevel}`}
      className="rounded-2xl border border-[#263247] bg-[#131B2B] p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-slate-200">Offer risk score</h2>
        <span
          className="rounded-full border px-2.5 py-1 text-[10px] font-bold tracking-wider"
          style={{ color, borderColor: `${color}80`, backgroundColor: `${color}1A` }}
        >
          {label}
        </span>
      </div>

      <div className="relative mx-auto mt-4 max-w-[260px]">
        <svg viewBox="0 0 200 120" role="img" aria-hidden="true" className="w-full overflow-visible">
          <path
            d="M 20 100 A 80 80 0 0 1 180 100"
            pathLength="100"
            fill="none"
            stroke="#263247"
            strokeWidth="14"
            strokeLinecap="round"
          />
          <path
            d="M 20 100 A 80 80 0 0 1 180 100"
            pathLength="100"
            fill="none"
            stroke={color}
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={`${normalizedScore} 100`}
            className="transition-[stroke-dasharray] duration-700 ease-out"
          />
          <g transform={`rotate(${needleRotation} 100 100)`}>
            <line
              x1="100"
              y1="100"
              x2="100"
              y2="38"
              stroke="#F8FAFC"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </g>
          <circle cx="100" cy="100" r="7" fill="#0B0F17" stroke="#F8FAFC" strokeWidth="3" />
          <text x="20" y="118" fill="#94A3B8" fontSize="9">0</text>
          <text x="174" y="118" fill="#94A3B8" fontSize="9">100</text>
        </svg>
        <div className="absolute inset-x-0 bottom-1 text-center">
          <span className="text-3xl font-bold tabular-nums text-white transition-colors duration-300">{normalizedScore}</span>
          <span className="ml-1 text-xs text-slate-400">/ 100</span>
        </div>
      </div>

      <div className="mt-3 rounded-lg border border-[#263247] bg-[#0B0F17] px-3 py-2">
        <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500">Scan fingerprint</p>
        <p className="mt-1 break-all font-mono text-xs text-[#B8FF2C]">{fingerprint}</p>
        <p className="mt-1 text-[10px] leading-4 text-slate-500">
          A deterministic content fingerprint used to group repeat scans, not a user identity.
        </p>
      </div>
    </section>
  )
}
