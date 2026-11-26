/*
 * Hero art drawn for Zemmix (the reference shows a vault ring with products inside; here: a storefront ring with one service
 * card floating in it). Rings turn slowly; the card floats. Pure SVG + CSS, no images to load.
 */
export function HeroArt() {
  return (
    <div className="hero-art" aria-hidden="true">
      <svg className="ha-ring" viewBox="0 0 600 600">
        <defs>
          <radialGradient id="ha-core" cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#3a0d46" />
            <stop offset="0.6" stopColor="#14081a" />
            <stop offset="1" stopColor="#050308" />
          </radialGradient>
          <linearGradient id="ha-rim" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f5d0fe" />
            <stop offset="0.35" stopColor="#d946ef" />
            <stop offset="0.7" stopColor="#7c3aed" />
            <stop offset="1" stopColor="#f5d0fe" />
          </linearGradient>
          <filter id="ha-blur">
            <feGaussianBlur stdDeviation="14" />
          </filter>
        </defs>
        <circle cx="300" cy="300" r="250" fill="none" stroke="#d946ef" strokeWidth="28" opacity="0.35" filter="url(#ha-blur)" className="glow-pulse" />
        <circle cx="300" cy="300" r="262" fill="none" stroke="#2a2531" strokeWidth="22" />
        <circle cx="300" cy="300" r="250" fill="url(#ha-core)" stroke="url(#ha-rim)" strokeWidth="10" />
        <g className="orbit">
          {[214, 196, 178].map((r, i) => (
            <circle key={r} cx="300" cy="300" r={r} fill="none" stroke={i === 0 ? "#e879f9" : "rgba(232,121,249,.45)"} strokeWidth={i === 0 ? 2.5 : 1.2} strokeDasharray={i === 1 ? "6 10" : undefined} />
          ))}
          <circle cx="300" cy="86" r="5" fill="#f6e3ae" />
        </g>
        <g className="orbit rev">
          {Array.from({ length: 12 }, (_, i) => (
            <rect key={i} x="292" y="30" width="16" height="28" rx="3" fill={i % 3 === 0 ? "#2dd4bf" : "#3b3344"} opacity={i % 3 === 0 ? 0.8 : 1} transform={`rotate(${i * 30} 300 300)`} />
          ))}
        </g>
        <ellipse cx="300" cy="470" rx="150" ry="18" fill="#d946ef" opacity="0.25" filter="url(#ha-blur)" />
      </svg>
      <div className="card" style={{ background: "linear-gradient(160deg,#17121d,#0a080d)", borderColor: "rgba(217,70,239,.45)", padding: 18 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="badge mag">Service #1</span>
          <span className="badge proto">Prototype</span>
        </div>
        <p className="mt-4 font-[family-name:var(--font-display)] text-[19px] leading-tight">Project-news summariser</p>
        <p className="mt-1 text-[12.5px] leading-snug text-muted">Points with their source links, from up to five public pages or feeds.</p>
        <div className="mt-4 grid grid-cols-2 gap-2 text-[11px]">
          <span className="mono faint">PRICE / TASK</span>
          <span className="mono text-right">0.50 USDG</span>
          <span className="mono faint">DELIVERY</span>
          <span className="mono text-right">≤ 1 day</span>
          <span className="mono faint">REVIEW</span>
          <span className="mono text-right">2 days</span>
        </div>
        <div className="mt-4 flex items-center justify-between">
          <span className="badge sample">Sample data</span>
          <span className="btn-round" style={{ width: 34, height: 34, fontSize: 16 }}>
            +
          </span>
        </div>
      </div>
    </div>
  );
}
