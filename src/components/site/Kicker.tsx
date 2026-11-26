/* The reference's section kicker: "01 ——— LABEL" in mono, the bar draws in when the section enters (Motion.tsx). */
export function Kicker({ n, label, center = false }: { n?: string; label: string; center?: boolean }) {
  return (
    <p className={`kicker ${center ? "justify-center" : ""}`} data-kicker="" data-reveal="">
      {n ? <span className="n">{n}</span> : null}
      <span className="bar" aria-hidden="true" />
      <span>{label}</span>
    </p>
  );
}

/** Badge for every feature: "Prototype" really runs here, "Concept" is not built, "Sample data" is not from a live source. */
export function Tag({ kind }: { kind: "proto" | "concept" | "sample" | "live" }) {
  const text = { proto: "Prototype", concept: "Concept", sample: "Sample data", live: "Live" }[kind];
  return <span className={`badge ${kind === "live" ? "gold" : kind}`}>{text}</span>;
}
