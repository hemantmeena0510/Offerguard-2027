export default function OfferSceneArtwork() {
  return (
    <svg
      className="og-hero__scene-art"
      viewBox="25 25 250 220"
      role="presentation"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="og-scene-black" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#202923" />
          <stop offset="1" stopColor="#080b09" />
        </linearGradient>
        <linearGradient id="og-scene-face" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#18201b" />
          <stop offset="1" stopColor="#090d0a" />
        </linearGradient>
        <radialGradient id="og-scene-glow">
          <stop offset="0" stopColor="#35c943" stopOpacity="0.32" />
          <stop offset="1" stopColor="#35c943" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="og-scene-shadow">
          <stop offset="0" stopColor="#000" stopOpacity="0.9" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <filter id="og-scene-drop-shadow" x="-35%" y="-35%" width="170%" height="190%">
          <feDropShadow dx="0" dy="12" stdDeviation="7" floodColor="#000" floodOpacity="0.8" />
        </filter>
      </defs>

      <ellipse cx="150" cy="225" rx="112" ry="24" fill="url(#og-scene-shadow)" />
      <ellipse cx="150" cy="155" rx="78" ry="62" fill="url(#og-scene-glow)" />

      <g className="og-scene-object" filter="url(#og-scene-drop-shadow)" strokeLinejoin="round">
        <g className="og-scene-box og-scene-box--outer">
          <path d="m39 142 111-58 111 58-111 59z" fill="#35c943" fillOpacity="0.035" stroke="#5be56a" strokeOpacity="0.65" />
          <path d="m39 142 111 59v11l-111-59z" fill="#14541b" fillOpacity="0.28" stroke="#35c943" strokeOpacity="0.45" />
          <path d="m150 201 111-59v11l-111 59z" fill="#113d17" fillOpacity="0.42" stroke="#35c943" strokeOpacity="0.55" />
        </g>
        <g className="og-scene-box og-scene-box--inner">
          <path d="m67 142 83-43 83 43-83 44z" fill="#35c943" fillOpacity="0.045" stroke="#5be56a" strokeOpacity="0.38" />
        </g>

        <g className="og-flying-document og-flying-document--left">
          <path d="m36 68 27-13 19 10v35l-28 14-18-10z" fill="url(#og-scene-face)" stroke="#657267" />
          <path d="m63 55 1 12 18-2" fill="#29342c" stroke="#657267" />
          <path d="m43 74 18-9m-18 17 22-11m-22 19 16-8" fill="none" stroke="#94a094" strokeOpacity="0.8" strokeWidth="1.5" />
          <path d="m43 74 10-5" fill="none" stroke="#5be56a" strokeWidth="2" />
        </g>

        <g className="og-flying-document og-flying-document--right">
          <path d="m215 43 25-8 17 10v32l-25 11-17-9z" fill="url(#og-scene-face)" stroke="#647266" />
          <path d="m240 35 0 11 17-1" fill="#27342b" stroke="#647266" />
          <path d="m221 52 17-6m-17 14 21-7m-21 15 15-5" fill="none" stroke="#879488" strokeOpacity="0.8" strokeWidth="1.5" />
          <path d="m221 52 9-3" fill="none" stroke="#5be56a" strokeWidth="2" />
        </g>

        <g className="og-flying-document og-flying-document--small">
          <path d="m222 114 16-7 12 7v20l-17 8-11-7z" fill="#141a16" stroke="#4c5c50" />
          <path d="m227 121 12-5m-12 10 13-5" fill="none" stroke="#7e8d81" strokeWidth="1.4" />
        </g>

        <g className="og-chair">
          <path d="m119 88 10-8 39 9 4 43-9 9-39-9z" fill="#080b09" stroke="#48564b" />
          <path d="m119 88 39 9 3 43-37-9z" fill="url(#og-scene-black)" stroke="#657467" />
          <path d="m158 97 10-8 4 43-11 8z" fill="#0b100d" stroke="#48564b" />
          <path d="m126 99 28 7m-27 0 28 7" fill="none" stroke="#26332a" strokeWidth="1.5" />

          <path d="m103 141 43-22 49 22-44 24z" fill="#202923" stroke="#718073" />
          <path d="m103 141 48 24v13l-48-24z" fill="#111713" stroke="#4a574d" />
          <path d="m151 165 44-24v13l-44 24z" fill="#0b100d" stroke="#4a574d" />
          <path d="m112 144 34-17 38 17-34 18z" fill="#121914" stroke="#354238" />

          <path d="m120 130-13-5v-18m70 18 13-6v-18" fill="none" stroke="#4b594f" strokeWidth="4" />
          <path d="m102 106 14 1m66-1 14-1" fill="none" stroke="#829083" strokeLinecap="round" strokeWidth="3" />
          <path d="m151 178v24m0 0-37 17m37-17 38 14m-38-14-1 22" fill="none" stroke="#59665b" strokeWidth="4" />
          <path d="m151 178v24m0 0-37 17m37-17 38 14m-38-14-1 22" fill="none" stroke="#1b241d" strokeWidth="1.5" />
          <ellipse cx="112" cy="220" rx="7" ry="4" fill="#090d0a" stroke="#637066" />
          <ellipse cx="191" cy="217" rx="7" ry="4" fill="#090d0a" stroke="#637066" />
          <ellipse cx="150" cy="226" rx="7" ry="4" fill="#090d0a" stroke="#637066" />
        </g>

        <g className="og-scene-lock">
          <path
            className="og-scene-lock__shackle"
            d="M139 105v-7a11 11 0 0 1 22 0v7"
            fill="none"
            stroke="#79ed82"
            strokeLinecap="round"
            strokeWidth="3"
          />
          <path d="M136 103h29v23h-29z" fill="#111914" stroke="#5be56a" strokeWidth="1.5" />
          <circle cx="150.5" cy="112" r="2.5" fill="#8df597" />
          <path d="m150.5 114 0 5" stroke="#8df597" strokeLinecap="round" strokeWidth="2" />
        </g>

        <g className="og-floating-key">
          <circle cx="241" cy="98" r="9" fill="#0c110e" stroke="#8df597" strokeWidth="2" />
          <circle cx="241" cy="98" r="3" fill="none" stroke="#5be56a" strokeWidth="1.5" />
          <path d="M232 98h-27l-6 6 5 5 6-6h8l5-5" fill="none" stroke="#6be276" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" />
        </g>
      </g>
    </svg>
  )
}
