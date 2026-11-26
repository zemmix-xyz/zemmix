import type { TaskResult } from "@/lib/summarise/service";
import { shortAddress } from "@/config/brand";

/* A summariser result: the points with their source links, then what was read from each source and the hashes. */
export function ResultView({ result, resultHash, compact = false }: { result: TaskResult; resultHash?: string; compact?: boolean }) {
  return (
    <div data-testid="result-view">
      {result.points.length === 0 ? (
        <p className="note warn">No sentences long enough were found in these sources. Pages that need JavaScript to show text return little.</p>
      ) : (
        <ol className="points">
          {result.points.map((p, i) => (
            <li key={i}>
              {p.text}
              <a href={p.url} target="_blank" rel="noreferrer">
                {p.title ? `${p.title.slice(0, 70)} · ` : ""}
                {p.url.replace(/^https:\/\//, "").slice(0, 80)}
                {p.date ? ` · ${p.date.slice(0, 10)}` : ""}
              </a>
            </li>
          ))}
        </ol>
      )}
      {compact ? null : (
        <div className="mt-4 grid gap-2">
          {result.sources.map((s) => (
            <p key={s.url} className="hashline">
              {s.status === "ok" ? "✓" : "✗"} {s.url.replace(/^https:\/\//, "").slice(0, 60)} · {s.kind ?? "?"} · {s.items} items · {s.bytes.toLocaleString("en-US")} bytes
              {s.error ? ` · ${s.error}` : ""}
            </p>
          ))}
          <p className="hashline">method: {result.method}</p>
          <p className="hashline">input hash: {result.inputHash}</p>
          {resultHash ? <p className="hashline">result hash: {resultHash}</p> : null}
          <p className="text-[12.5px] text-[var(--faint)]">{result.limits}</p>
        </div>
      )}
      {compact && resultHash ? <p className="hashline mt-3">result hash {shortAddress(resultHash, 10, 8)}</p> : null}
    </div>
  );
}
