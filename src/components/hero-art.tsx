/** Decorative: a laptop and a phone mid-diagnosis. Hidden from assistive technology. */
export function HeroArt() {
  return (
    <svg className="hero-art" viewBox="0 0 460 330" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="screen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7c6cff" />
          <stop offset="0.55" stopColor="#5546e8" />
          <stop offset="1" stopColor="#2b1f8f" />
        </linearGradient>
        <linearGradient id="metal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e9eaf2" />
          <stop offset="1" stopColor="#bfc2d4" />
        </linearGradient>
        <radialGradient id="glow">
          <stop offset="0" stopColor="#8b7bff" stopOpacity="0.45" />
          <stop offset="1" stopColor="#8b7bff" stopOpacity="0" />
        </radialGradient>
        <filter id="lift" x="-60%" y="-90%" width="220%" height="320%">
          <feDropShadow dx="0" dy="14" stdDeviation="14" floodColor="#1b1650" floodOpacity="0.22" />
        </filter>
      </defs>

      <ellipse cx="230" cy="165" rx="230" ry="165" fill="url(#glow)" />

      {/* Laptop */}
      <g filter="url(#lift)">
        <rect x="78" y="48" width="300" height="196" rx="16" fill="#14152b" />
        <rect x="87" y="57" width="282" height="178" rx="8" fill="url(#screen)" />
        <path d="M50 244h356l-8 12a14 14 0 0 1-11 6H69a14 14 0 0 1-11-6l-8-12Z" fill="url(#metal)" />
        <rect x="198" y="244" width="60" height="6" rx="3" fill="#a9acc2" />
      </g>
      <circle cx="320" cy="80" r="70" fill="#fff" opacity="0.07" />
      <circle cx="150" cy="220" r="55" fill="#fff" opacity="0.06" />
      <path
        d="M110 150h38l12-30 20 62 16-44 10 12h66"
        fill="none"
        stroke="#fff"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.9"
      />

      {/* Phone with a diagnosis checklist */}
      <g filter="url(#lift)">
        <rect x="296" y="96" width="122" height="216" rx="24" fill="#14152b" />
        <rect x="302" y="102" width="110" height="204" rx="19" fill="#fff" />
      </g>
      <rect x="340" y="110" width="34" height="9" rx="4.5" fill="#14152b" />
      <text x="314" y="143" className="art-title">Diagnosis</text>
      {["Battery", "Screen", "Charging"].map((label, i) => (
        <g key={label} transform={`translate(310 ${158 + i * 38})`}>
          <rect width="94" height="30" rx="10" fill="#f4f3ff" />
          <circle cx="16" cy="15" r="8" fill={i < 2 ? "#12a46a" : "#5546e8"} />
          {i < 2 ? (
            <path d="m12 15 3 3 5-6" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          ) : (
            <circle cx="16" cy="15" r="2.5" fill="#fff" />
          )}
          <text x="29" y="20" className="art-label">{label}</text>
        </g>
      ))}

      {/* Floating chip */}
      <g transform="translate(0 -68)">
        <g filter="url(#lift)">
          <rect x="26" y="92" width="136" height="48" rx="15" fill="#fff" />
        </g>
        <circle cx="50" cy="116" r="13" fill="#efedff" />
        <circle cx="50" cy="116" r="7.5" fill="none" stroke="#5546e8" strokeWidth="1.8" />
        <path
          d="M50 112v4l3 2"
          fill="none"
          stroke="#5546e8"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <text x="72" y="113" className="art-strong">30 minutes</text>
        <text x="72" y="129" className="art-small">one visit</text>
      </g>
    </svg>
  );
}
