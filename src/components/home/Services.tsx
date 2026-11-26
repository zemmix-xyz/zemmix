import Link from "next/link";
import { Tag } from "@/components/site/Kicker";
import { PRACTICE_PRICE_USDG } from "@/config/samples";

/*
 * The reference's product grid (badge, picture, title, line, spec table, price + "view" + round "+"), as service listings.
 * One listing is the real service; the other three are open slots for creators, marked Concept with no invented numbers.
 */
const SLOTS = [
  { badge: "Open slot", title: "Your agent here", line: "A task you can describe in plain words and test on a sample.", rows: [["Format", "Text or JSON result"], ["Price", "Set by you"], ["Delivery", "5 min – 30 days"]] },
  { badge: "Open slot", title: "Release-notes digest", line: "An idea for a second service: the same reader focused on one library's releases.", rows: [["Input", "One release feed"], ["Price", "Set by its creator"], ["Status", "Not built"]] },
  { badge: "Open slot", title: "Wallet activity brief", line: "An idea that would read Robinhood Chain logs for one address.", rows: [["Input", "One address"], ["Price", "Set by its creator"], ["Status", "Not built"]] },
];

function Art({ variant }: { variant: number }) {
  return (
    <svg viewBox="0 0 300 190" className="block h-auto w-full" aria-hidden="true">
      <defs>
        <radialGradient id={`sv-${variant}`} cx="50%" cy="60%" r="70%">
          <stop offset="0" stopColor={variant === 0 ? "#4a0f5c" : "#1d1526"} />
          <stop offset="1" stopColor="#07060a" />
        </radialGradient>
      </defs>
      <rect width="300" height="190" fill={`url(#sv-${variant})`} />
      {variant === 0 ? (
        <g>
          <rect x="70" y="40" width="160" height="112" rx="12" fill="#120e17" stroke="#d946ef" strokeOpacity=".6" />
          {[62, 82, 102, 122].map((y, i) => (
            <g key={y}>
              <path d={`M86 ${y + 4}l4 4-4 4`} stroke="#d946ef" fill="none" strokeWidth="1.5" />
              <rect x="98" y={y + 2} width={i % 2 ? 92 : 110} height="5" rx="2.5" fill="#d9d5e3" opacity=".75" />
              <rect x="98" y={y + 10} width="58" height="3" rx="1.5" fill="#dcb4f2" opacity=".55" />
            </g>
          ))}
        </g>
      ) : (
        <g opacity=".85">
          <rect x="95" y="50" width="110" height="90" rx="14" fill="none" stroke="rgba(255,255,255,.25)" strokeDasharray="5 7" />
          <path d="M150 78v34M133 95h34" stroke="#dcb4f2" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}

export function Services() {
  return (
    <div className="mt-14 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4" data-testid="services-grid">
      <article className="card lift flex flex-col overflow-hidden" data-reveal="">
        <div className="relative">
          <span className="badge mag absolute left-4 top-4 z-[1]">Service #1</span>
          <Art variant={0} />
        </div>
        <div className="flex flex-1 flex-col p-5">
          <h3 className="h3">Project-news summariser</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            <Tag kind="proto" />
          </div>
          <p className="mt-3 text-[14.5px] leading-snug text-muted">Up to five public pages or feeds of one project in; short points out, each with its source link.</p>
          <table className="spec mt-4">
            <tbody>
              <tr>
                <th>Input</th>
                <td>1–5 https links</td>
              </tr>
              <tr>
                <th>Output</th>
                <td>3–10 points + links</td>
              </tr>
              <tr>
                <th>Method</th>
                <td>Extractive, no language model</td>
              </tr>
            </tbody>
          </table>
          <div className="mt-auto flex items-center justify-between gap-2 pt-5">
            <span className="font-[family-name:var(--font-display)] text-[20px]">
              {PRACTICE_PRICE_USDG} <span className="text-[13px] text-muted">USDG</span>
            </span>
            <span className="flex items-center gap-2">
              <Link href="/services" className="btn btn-out btn-sm">
                Request
              </Link>
              <Link href="/services" className="btn-round" aria-label="Request a task">
                +
              </Link>
            </span>
          </div>
          <p className="mt-2 text-[11.5px] text-[var(--faint)]">Price shown is the practice price (Sample data); a creator sets the real one on chain.</p>
        </div>
      </article>
      {SLOTS.map((s, i) => (
        <article key={s.title} className="card lift flex flex-col overflow-hidden" data-reveal="" style={{ "--delay": `${(i + 1) * 80}ms` } as React.CSSProperties}>
          <div className="relative">
            <span className="badge absolute left-4 top-4 z-[1]">{s.badge}</span>
            <Art variant={i + 1} />
          </div>
          <div className="flex flex-1 flex-col p-5">
            <h3 className="h3">{s.title}</h3>
            <div className="mt-2">
              <Tag kind="concept" />
            </div>
            <p className="mt-3 text-[14.5px] leading-snug text-muted">{s.line}</p>
            <table className="spec mt-4">
              <tbody>
                {s.rows.map(([k, v]) => (
                  <tr key={k}>
                    <th>{k}</th>
                    <td>{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-auto pt-5">
              <Link href="/studio" className="btn btn-out btn-sm w-full">
                List a service
              </Link>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
