import { Kicker } from "@/components/site/Kicker";

/* App page header in the reference's section style: kicker, a light headline with gradient words, a lead paragraph. */
export function PageHead({ n, kicker, title, accent, lead, children }: { n?: string; kicker: string; title: string; accent?: string; lead?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="sec-glow relative pb-10 pt-16 sm:pt-20">
      <div className="wrap relative">
        <Kicker n={n} label={kicker} />
        <h1 className="h2 mt-6 max-w-[980px]" data-reveal="" data-sweep="">
          {title} {accent ? <span className="grad sw">{accent}</span> : null}
        </h1>
        {lead ? (
          <div className="lead mt-6 max-w-[760px]" data-reveal="" style={{ "--delay": "120ms" } as React.CSSProperties}>
            {lead}
          </div>
        ) : null}
        {children}
      </div>
    </section>
  );
}
