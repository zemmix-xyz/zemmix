import Link from "next/link";
import { BRAND, CHAIN, hasGithub } from "@/config/brand";
import { NAV } from "@/config/nav";
import { CaBox } from "@/components/site/CaCopy";
import { Wordmark } from "@/components/site/Mark";
import { Emblem } from "@/components/site/Emblem";

/* The reference's footer: mono corner lines, a round emblem glowing over one giant uppercase word, then plain link columns. */
export function SiteFooter() {
  return (
    <footer className="ft" data-testid="footer">
      <div className="wrap ft-coords">
        <span>chain {CHAIN.id} · gas ETH</span>
        <span className="hidden sm:inline">pay per task · USDG</span>
      </div>
      <div className="wrap relative">
        <div className="mx-auto -mb-4 mt-10 w-[220px] max-w-[60vw] sm:w-[280px]">
          <Emblem />
        </div>
        <p className="ft-word" aria-hidden="true">
          Pay per task
        </p>
      </div>
      <div className="wrap mt-16 grid grid-cols-1 gap-10 pb-12 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="min-w-0">
          <Wordmark size={19} />
          <p className="mt-5 max-w-[440px] text-[15px] leading-relaxed text-muted">{BRAND.slogan}</p>
          <CaBox testid="footer-ca" className="mt-6 max-w-[460px]" />
        </div>
        <div>
          <h4>Product</h4>
          <ul>
            {NAV.map((n) => (
              <li key={n.href}>
                <Link href={n.href}>{n.label}</Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h4>Elsewhere</h4>
          <ul>
            <li>
              <a href={BRAND.x} target="_blank" rel="noreferrer">
                X {BRAND.xHandle}
              </a>
            </li>
            {hasGithub ? (
              <li>
                <a href={BRAND.github} target="_blank" rel="noreferrer">
                  GitHub
                </a>
              </li>
            ) : null}
            <li>
              <a href={CHAIN.explorer} target="_blank" rel="noreferrer">
                Explorer
              </a>
            </li>
            <li>
              <Link href="/llms.txt">llms.txt</Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="wrap flex flex-col gap-2 border-t border-[var(--line)] py-6 text-[12.5px] text-[var(--faint)] sm:flex-row sm:justify-between">
        <span>
          © {new Date().getFullYear()} {BRAND.name}. Prototype on {CHAIN.name}; not affiliated with Robinhood. Not financial advice.
        </span>
        <span className="mono">{BRAND.domain}</span>
      </div>
    </footer>
  );
}
