/*
 * Zemmix mark (placeholder until the owner's logo arrives; referensi/tools/apply-owner-assets.mjs swaps the image files): a
 * storefront "Z" made of two counters and one stroke, gold edge on a dark tile. Drawn here as SVG so it stays sharp at every size.
 */
export function MarkGlyph({ size = 34 }: { size?: number }) {
  return (
    <span className="mark-box" style={{ width: size, height: size }} data-testid="brand-mark" aria-hidden="true">
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 32 32" fill="none">
        <defs>
          <linearGradient id="zx-mk" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#f0abfc" />
            <stop offset="0.5" stopColor="#d946ef" />
            <stop offset="1" stopColor="#8b5cf6" />
          </linearGradient>
        </defs>
        <path d="M5 6h22v4.2L12.4 22H27v4H5v-4.2L19.6 10H5z" fill="url(#zx-mk)" />
        <path d="M5 14.5h6.5M20.5 17.5H27" stroke="#f6e3ae" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </span>
  );
}

/** Wordmark: the mark + "Zemmix" with the reference's coloured suffix treatment on ".xyz". */
export function Wordmark({ size = 21, tld = true }: { size?: number; tld?: boolean }) {
  return (
    <span className="wordmark" style={{ fontSize: size }}>
      <MarkGlyph size={Math.round(size * 2)} />
      <span>
        Zemmix{tld ? <span className="tld">.xyz</span> : null}
      </span>
    </span>
  );
}
