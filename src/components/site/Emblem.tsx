/* Round emblem (our own drawing): a dial with tick marks, a gold ring and the mark, slowly turning rings around it. */
export function Emblem({ className = "" }: { className?: string }) {
  const ticks = Array.from({ length: 60 }, (_, i) => i);
  return (
    <svg viewBox="0 0 300 300" className={`block h-auto w-full ${className}`} aria-hidden="true">
      <defs>
        <radialGradient id="em-bg" cx="50%" cy="45%" r="55%">
          <stop offset="0" stopColor="#2a1033" />
          <stop offset="1" stopColor="#07060a" />
        </radialGradient>
        <linearGradient id="em-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6e3ae" />
          <stop offset="0.5" stopColor="#e3bf68" />
          <stop offset="1" stopColor="#a8823a" />
        </linearGradient>
        <linearGradient id="em-mag" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f0abfc" />
          <stop offset="0.5" stopColor="#d946ef" />
          <stop offset="1" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      <circle cx="150" cy="150" r="146" fill="none" stroke="rgba(217,70,239,.25)" />
      <g className="orbit">
        <circle cx="150" cy="150" r="138" fill="none" stroke="rgba(255,255,255,.12)" strokeDasharray="2 6" />
        <circle cx="150" cy="12" r="3" fill="#d946ef" />
      </g>
      <circle cx="150" cy="150" r="124" fill="url(#em-bg)" stroke="#2c2733" strokeWidth="6" />
      <g className="orbit rev">
        {ticks.map((i) => (
          <line key={i} x1="150" y1="34" x2="150" y2={i % 5 === 0 ? 46 : 40} stroke={i % 5 === 0 ? "#e3bf68" : "rgba(255,255,255,.35)"} strokeWidth={i % 5 === 0 ? 2 : 1} transform={`rotate(${i * 6} 150 150)`} />
        ))}
      </g>
      <circle cx="150" cy="150" r="88" fill="none" stroke="url(#em-gold)" strokeWidth="5" />
      <circle cx="150" cy="150" r="76" fill="#0b0910" stroke="rgba(255,255,255,.08)" />
      <path d="M118 112h64v12l-42 40h42v12h-64v-12l42-40h-42z" fill="url(#em-mag)" />
      <path d="M118 138h18M164 150h18" stroke="#f6e3ae" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
