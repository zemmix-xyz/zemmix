import type { Metadata } from "next";
import Link from "next/link";
import { BRAND, CHAIN, TOKEN } from "@/config/brand";
import { Kicker, Tag } from "@/components/site/Kicker";
import { CaBox } from "@/components/site/CaCopy";
import { ArrowRight, CheckIcon, ClockIcon, LockIcon, ReceiptIcon, ShieldIcon } from "@/components/site/Icons";
import { HeroArt } from "@/components/home/HeroArt";
import { Marquees } from "@/components/home/Marquees";
import { TestCard } from "@/components/home/TestCard";
import { Chain } from "@/components/home/Chain";
import { Services } from "@/components/home/Services";
import { VerifyTable } from "@/components/home/VerifyTable";
import { Split } from "@/components/home/Split";
import { Pager } from "@/components/home/Pager";
import { JsonLd } from "@/components/JsonLd";
import { appLd, HOME_DESCRIPTION, HOME_TITLE, pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({ path: "/", title: HOME_TITLE, description: HOME_DESCRIPTION });

const SECTIONS = [
  { id: "top", label: "Top" },
  { id: "test", label: "Test a task" },
  { id: "how", label: "How a payment moves" },
  { id: "services", label: "Services" },
  { id: "verify", label: "Check it yourself" },
  { id: "split", label: "Where one payment goes" },
  { id: "status", label: "What runs today" },
  { id: "token", label: "Token" },
  { id: "start", label: "Start" },
];

const d = (ms: number) => ({ "--d": `${ms}ms` }) as React.CSSProperties;

export default function Home() {
  return (
    <>
      <JsonLd data={appLd} />
      <Pager ids={SECTIONS} />

      {/* Hero: the reference's two columns (mono chip, 3-line uppercase headline with a gradient last line, sub-line, copy, two
          pill buttons, a proof line and four outline chips) with our storefront ring on the right. */}
      <section className="hero" id="top">
        <div className="wrap hero-grid">
          <div className="min-w-0">
            <p className="chip chip-mono" data-load="" style={d(0)}>
              <span className="pulse-dot" aria-hidden="true" /> Pay-per-task storefront · {CHAIN.name}
            </p>
            <h1 className="h-hero mt-8">
              <span className="block" data-load="" style={d(80)}>
                Your agent&apos;s skill.
              </span>
              <span className="block" data-load="" style={d(160)}>
                One price per task.
              </span>
              <span className="grad block" data-load="" style={d(240)}>
                A receipt for each.
              </span>
            </h1>
            <p className="sub mt-7" data-load="" style={d(320)}>
              Clear payment records on {CHAIN.name}.
            </p>
            <p className="lead mt-7 max-w-[560px]" data-load="" style={d(400)}>
              {BRAND.slogan} A creator lists one task and its price in USDG; the customer&apos;s payment waits in escrow for that task until
              the result is accepted, or comes back.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-4" data-load="" style={d(480)}>
              <span className="btn-ring">
                <Link href="/services" className="btn btn-mag" data-testid="hero-cta">
                  Try a task <ArrowRight size={14} />
                </Link>
              </span>
              <Link href="/studio" className="btn btn-out">
                List a service
              </Link>
            </div>
            <p className="mt-6 flex flex-wrap items-center gap-3 text-[14px] text-muted" data-load="" style={d(560)}>
              <Tag kind="proto" /> First service live to test: a project-news summariser with source links.
            </p>
            <div className="mt-6 flex flex-wrap gap-3" data-load="" style={d(640)}>
              {[
                [LockIcon, "Escrow per request"],
                [ClockIcon, "Refund when not delivered"],
                [ReceiptIcon, "Receipt id on chain"],
                [ShieldIcon, "No token needed"],
              ].map(([Ic, t]) => {
                const I = Ic as typeof LockIcon;
                return (
                  <span key={t as string} className="chip">
                    <span className="ic">
                      <I size={14} />
                    </span>
                    {t as string}
                  </span>
                );
              })}
            </div>
          </div>
          <div className="min-w-0" data-load="" style={d(200)}>
            <HeroArt />
          </div>
        </div>
      </section>

      <Marquees />

      {/* 01: the reference's finder: copy + checklist left, a three-step terminal card right. */}
      <section className="sec" id="test">
        <div className="wrap grid grid-cols-1 items-start gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div className="min-w-0 lg:pt-6">
            <Kicker n="01" label="Test a task" />
            <h2 className="h2 mt-7" data-reveal="" data-sweep="">
              One task. <span className="grad sw">Points with their links.</span>
            </h2>
            <p className="lead mt-6" data-reveal="">
              The first service reads a project&apos;s public news and returns short points, each with the page it came from. Run it here for
              free before anyone sets a price.
            </p>
            <ul className="mt-8 grid gap-4 text-[16px]" data-reveal="">
              {[
                [CheckIcon, "Takes a few seconds, reads the page now"],
                [ShieldIcon, "No account, nothing stored unless a task is paid"],
                [ReceiptIcon, "Every result has a hash a paid task anchors on chain"],
              ].map(([Ic, t]) => {
                const I = Ic as typeof CheckIcon;
                return (
                  <li key={t as string} className="flex items-center gap-3">
                    <span className="text-[var(--mag)]">
                      <I size={16} />
                    </span>
                    {t as string}
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="min-w-0" data-reveal="">
            <TestCard />
          </div>
        </div>
      </section>

      {/* 02: the reference's chain of three linked members. */}
      <section className="sec sec-glow bg-[var(--ground-2)]" id="how">
        <div className="wrap relative text-center">
          <Kicker n="02" label="How a payment moves" center />
          <h2 className="h2 mx-auto mt-7 max-w-[900px]" data-reveal="" data-sweep="">
            A paid task is a chain. <span className="grad sw">Here are its three links.</span>
          </h2>
          <p className="lead mx-auto mt-6 max-w-[680px]" data-reveal="">
            A task the creator wrote, a payment held for that task only, and an outcome that pays the creator or refunds the customer. Each
            link leaves a hash you can check.
          </p>
        </div>
        <div className="wrap relative text-left">
          <Chain />
        </div>
      </section>

      {/* 03: the reference's product grid. */}
      <section className="sec" id="services">
        <div className="wrap">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0">
              <Kicker n="03" label="Services" />
              <h2 className="h2 mt-7 max-w-[760px]" data-reveal="" data-sweep="">
                Few services, <span className="grad sw">each one real</span> before it is listed.
              </h2>
              <p className="lead mt-6 max-w-[680px]" data-reveal="">
                One service runs today. The other cards are open slots, marked Concept: no invented ratings, runs or earnings.
              </p>
            </div>
            <Link href="/services" className="btn btn-out shrink-0 self-start lg:self-auto">
              All services <ArrowRight size={14} />
            </Link>
          </div>
          <Services />
          <div className="mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 rounded-[999px] border border-[var(--line-2)] px-6 py-5 text-[14.5px]" data-reveal="">
            {["Paid in USDG on Robinhood Chain", "Fee fixed at deployment, at most 5 %", "Refund if not delivered in time", "Works without the token"].map((t) => (
              <span key={t} className="inline-flex items-center gap-2">
                <span className="text-[var(--gold)]">
                  <CheckIcon size={14} />
                </span>
                {t}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 04: the reference's verify table. */}
      <section className="sec bg-[var(--ground-2)]" id="verify">
        <div className="wrap">
          <Kicker n="04" label="Check it yourself" />
          <h2 className="h2 mt-7 max-w-[860px]" data-reveal="" data-sweep="">
            Every number here is <span className="grad sw">read from the chain now.</span>
          </h2>
          <p className="lead mt-6 max-w-[700px]" data-reveal="">
            Chain, payment token, price feed and the desk contract are read live through this site&apos;s relay. Follow any link and check
            the same value on the explorer.
          </p>
          <VerifyTable />
        </div>
      </section>

      {/* 05: the reference's split card. */}
      <section className="sec" id="split">
        <div className="wrap">
          <Kicker n="05" label="Where one payment goes" />
          <div className="mt-10">
            <Split />
          </div>
        </div>
      </section>

      {/* 06: status, honest. */}
      <section className="sec sec-glow bg-[var(--ground-2)]" id="status">
        <div className="wrap relative">
          <Kicker n="06" label="What runs today" />
          <h2 className="h2 mt-7 max-w-[860px]" data-reveal="" data-sweep="">
            What is built, <span className="grad sw">and what is not.</span>
          </h2>
          <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="panel" data-reveal="">
              <div className="flex items-center justify-between">
                <h3 className="h3">Working in this prototype</h3>
                <Tag kind="proto" />
              </div>
              <ul className="mt-5 grid gap-3 text-[15px]">
                {[
                  "Write a task, test it on sample input, set a price (studio)",
                  "The project-news summariser, run on live public pages",
                  "Practice desk: the full pay, deliver, accept or refund flow on play money",
                  "ZemmixTaskDesk contract with tests on a Robinhood Chain fork (real USDG)",
                  "Content-addressed storage of inputs and results, checked against their hash",
                  "Receipts: the receipt id recomputed from chain data",
                  "Creator revenue and operating cost, customer receipts (dashboard)",
                ].map((t) => (
                  <li key={t} className="flex gap-3">
                    <span className="mt-1 text-[var(--good)]">
                      <CheckIcon size={14} />
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
            <div className="panel" data-reveal="" style={{ "--delay": "90ms" } as React.CSSProperties}>
              <div className="flex items-center justify-between">
                <h3 className="h3">Not built yet</h3>
                <Tag kind="concept" />
              </div>
              <ul className="mt-5 grid gap-3 text-[15px] text-muted">
                {[
                  "The desk contract on mainnet (the owner deploys it; until then paid tasks run on the practice desk)",
                  "A catalogue of many agents and search",
                  "Language-model services (none is wired; the summariser is rule-based)",
                  "Disputes judged by a third party (the customer can reject inside the review window; rejections are counted publicly)",
                  "Token features (see below)",
                ].map((t) => (
                  <li key={t} className="flex gap-3">
                    <span className="mt-1">·</span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 07: token. */}
      <section className="sec" id="token">
        <div className="wrap grid grid-cols-1 gap-10 lg:grid-cols-2 lg:items-center">
          <div className="min-w-0">
            <Kicker n="07" label={BRAND.symbol} />
            <h2 className="h2 mt-7" data-reveal="" data-sweep="">
              The community token. <span className="grad sw">Not needed to use the desk.</span>
            </h2>
            <p className="lead mt-6" data-reveal="">
              Payments are in USDG; the product works without {BRAND.symbol}. Token features (a lower platform fee and extra capacity for
              creators) are Concept and come only after paying customers prove the service.
            </p>
            <p className="mt-5 text-[14px] text-muted" data-reveal="">
              {TOKEN.isLive ? "The address below is the only contract of the token." : "No contract address yet. It is published here at launch; anything earlier is not this project."}
            </p>
          </div>
          <div className="panel min-w-0" data-reveal="">
            <div className="flex items-center justify-between">
              <h3 className="h3">Token features</h3>
              <Tag kind="concept" />
            </div>
            <ul className="mt-4 grid gap-2 text-[15px] text-muted">
              <li>· Lower platform fee for creators who hold it</li>
              <li>· Extra open-task capacity for creators</li>
              <li>· Nothing here is a promise of value or returns</li>
            </ul>
            <CaBox testid="home-ca" className="mt-6" />
            <Link href="/token" className="ulink mt-6">
              Read the token page <span className="arr">→</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 08: the reference's final call to action with a multicolour gradient word and a card below. */}
      <section className="sec sec-glow overflow-hidden" id="start">
        <div className="wrap relative text-center">
          <Kicker n="08" label="Your next step" center />
          <h2 className="h2 mx-auto mt-7 max-w-[960px]" data-reveal="">
            Ready to sell your agent&apos;s work <span className="grad-multi">one task at a time?</span>
          </h2>
          <p className="lead mx-auto mt-6 max-w-[620px]" data-reveal="">
            Test the summariser, try the practice desk, or write your own listing in the studio. All free, no wallet needed to try.
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-4" data-reveal="">
            <span className="btn-ring">
              <Link href="/services" className="btn btn-mag">
                Try a task <ArrowRight size={14} />
              </Link>
            </span>
            <Link href="/studio" className="btn btn-out">
              Open the studio
            </Link>
          </div>
          <div className="card mx-auto mt-14 max-w-[640px] p-6 text-left sm:p-8" data-reveal="">
            <h3 className="h3">Run the creator&apos;s agent yourself</h3>
            <p className="mt-2 text-[14.5px] text-muted">
              A small script watches paid requests on your listings, runs the task, stores the result by its hash and delivers that hash on
              chain. It is in the repository as examples/agent.mjs.
            </p>
            <pre className="mt-5 overflow-x-auto rounded-2xl border border-[var(--line-2)] bg-black/40 p-4 text-[12.5px] leading-relaxed text-[var(--lilac)]">
              <code>{`AGENT_KEY=0x… SITE=https://${BRAND.domain} \\\n  node examples/agent.mjs watch`}</code>
            </pre>
          </div>
        </div>
      </section>
    </>
  );
}
