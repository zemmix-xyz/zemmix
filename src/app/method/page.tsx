import type { Metadata } from "next";
import Link from "next/link";
import { CHAIN, explorerAddress } from "@/config/brand";
import { CONTRACTS, deskLive } from "@/config/contracts";
import { USDG } from "@/config/dex";
import { PageHead } from "@/components/site/PageHead";
import { Kicker, Tag } from "@/components/site/Kicker";
import { JsonLd } from "@/components/JsonLd";
import { FAQ } from "@/lib/faq";
import { faqLd, pageMeta } from "@/lib/seo";
import { METHOD, RESULT_LIMITS } from "@/lib/summarise/service";

export const metadata: Metadata = pageMeta({
  path: "/method",
  title: "How it works | Zemmix",
  description: "The rules of the Zemmix task desk: listings, escrow per request, delivery and review windows, refunds, the fee cap, receipt ids, the summariser's method and its limits.",
});

const RULES: [string, string][] = [
  ["Listing", "A creator lists one task: payment token, price per task, delivery window (5 min to 30 days), review window (1 hour to 14 days), how many tasks may be open at once (1 to 1,000), and the hash of the task spec. The token never changes; price, windows, capacity and spec can, and each change raises the version."],
  ["Paying", "The customer pays exactly the current price and names the version and the most they agree to pay. If the listing changed in between, the contract refuses. The payment is measured on arrival: a token that takes a fee on transfer is refused."],
  ["Escrow", "Each request holds its own payment. Nothing is pooled across requests and nobody, including the deployer, can move it except through the outcomes below."],
  ["Delivery", "The creator delivers the hash of the result before the delivery deadline. The result file itself is stored by that hash; anyone can check the file against it."],
  ["Outcomes", "Accept (customer) or release (anyone, after the review window): the creator is credited the price minus the fee. Decline (creator, before delivery), reject (customer, inside the review window) or late (anyone, after the delivery deadline without a delivery): the customer is credited the full price."],
  ["Withdrawing", "Credits are pulled by their owner to any address they choose. A token that blocks one address cannot freeze anyone else's refund or payout."],
  ["Fee", "Fixed at deployment, at most 5 % (500 basis points), taken only from released payments, never from refunds, rounded down. No admin can change it."],
  ["Receipts", "Every outcome stores a receipt id: keccak256 over the parties (request, listing, customer, creator, token) and the amounts and hashes (gross, fee, net, input hash, result hash, outcome). The receipt page recomputes it."],
];

export default function MethodPage() {
  return (
    <>
      <JsonLd data={faqLd(FAQ)} />
      <PageHead kicker="How it works" title="The rules, in the order" accent="a payment meets them." lead="Everything below is enforced by the contract or by open code on this site. Where something is a limit, it says so." />
      <div className="wrap pb-28">
        <section className="vtab" id="contract">
          {RULES.map(([k, v], i) => (
            <div key={k} className="grid grid-cols-1 gap-3 border-t border-[var(--line)] p-6 first:border-t-0 md:grid-cols-[200px_minmax(0,1fr)]" data-reveal="">
              <p className="kicker">
                <span className="n">{String(i + 1).padStart(2, "0")}</span> {k}
              </p>
              <p className="text-[15.5px] leading-relaxed text-muted">{v}</p>
            </div>
          ))}
        </section>

        <section className="mt-16 grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="panel">
            <div className="flex items-center justify-between gap-2">
              <h2 className="h3">The contract</h2>
              <Tag kind={deskLive() ? "live" : "concept"} />
            </div>
            <p className="mt-3 text-[15px] text-muted">
              ZemmixTaskDesk with the internal library ZemmixFeeMath, Solidity 0.8.28. No admin, no upgrade, not payable; native ETH is not supported. Every refusal has a view that returns reason bits before anyone signs: checkListing, checkRequest, checkAction.
            </p>
            <p className="mt-3 text-[15px]">
              {deskLive() ? (
                <a className="elink" href={explorerAddress(CONTRACTS.desk)} target="_blank" rel="noreferrer">
                  {CONTRACTS.desk}
                </a>
              ) : (
                <span className="text-muted">Not deployed yet. Until it is, paid tasks run on the practice desk with the same rules.</span>
              )}
            </p>
            <p className="mt-3 text-[14px] text-muted">
              Anyone can prove an address runs this exact build: <code className="mono text-[13px]">npm run verify-deployment -- --desk &lt;address&gt; --desk-tx &lt;tx&gt;</code> compares the runtime and creation code byte for byte.
            </p>
          </div>
          <div className="panel">
            <div className="flex items-center justify-between gap-2">
              <h2 className="h3">Payment token</h2>
              <Tag kind="live" />
            </div>
            <p className="mt-3 text-[15px] text-muted">
              USDG on {CHAIN.name}, {USDG.decimals} decimals, at one fixed address. The site offers only this token; tokens that copy its symbol are not used. Its supply and code are read live on the home page.
            </p>
            <a className="elink mt-3 inline-block text-[14px]" href={explorerAddress(USDG.address)} target="_blank" rel="noreferrer">
              {USDG.address}
            </a>
          </div>
          <div className="panel" id="storage">
            <div className="flex items-center justify-between gap-2">
              <h2 className="h3">Inputs and results</h2>
              <Tag kind="proto" />
            </div>
            <p className="mt-3 text-[15px] text-muted">
              Stored on this site under keccak256 of their canonical JSON (keys sorted, no spaces) for 30 days. The contract holds only the hashes. A stored copy that does not match its hash is never served. When the site&apos;s shared store is not configured, copies live in one server instance&apos;s memory and can be lost on restart: keep your own copy.
            </p>
          </div>
          <div className="panel">
            <div className="flex items-center justify-between gap-2">
              <h2 className="h3">The summariser</h2>
              <Tag kind="proto" />
            </div>
            <p className="mt-3 text-[15px] text-muted">Method: {METHOD}. It reads RSS, Atom and plain pages over https only, refuses private network addresses, follows at most three redirects and reads at most 1.5 MB per page.</p>
            <p className="mt-3 text-[14px] text-[var(--faint)]">{RESULT_LIMITS}</p>
          </div>
        </section>

        <section className="mt-16">
          <Kicker label="Questions" />
          <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
            {FAQ.map((f) => (
              <details key={f.q} className="panel">
                <summary className="cursor-pointer font-[family-name:var(--font-display)] text-[18px]">{f.q}</summary>
                <p className="mt-3 text-[15px] leading-relaxed text-muted">{f.a}</p>
              </details>
            ))}
          </div>
          <p className="mt-10 text-[14px] text-muted">
            Ready to try? <Link className="elink" href="/services">Open the services</Link> or <Link className="elink" href="/studio">write a listing</Link>.
          </p>
        </section>
      </div>
    </>
  );
}
