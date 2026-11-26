/*
 * Zemmix mark: the owner's logo (public/brand/mark.webp, built by referensi/tools/apply-owner-assets.mjs) on the dark tile with the
 * gold edge. Plain <img>, not next/image, so the small sizes never render blank; the logo keeps its own magenta.
 */
const MARK_SRC = "/brand/mark.webp?v=c07113cd";

export function MarkGlyph({ size = 34 }: { size?: number }) {
  const inner = Math.round(size * 0.66);
  return (
    <span className="mark-box" style={{ width: size, height: size }} data-testid="brand-mark" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={MARK_SRC} alt="" width={inner} height={inner} style={{ width: inner, height: inner, objectFit: "contain" }} />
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
