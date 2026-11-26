import Link from "next/link";
import { hashJson } from "@/lib/summarise/canonical";
import { PenIcon, LockIcon, ReceiptIcon } from "@/components/site/Icons";

/*
 * The reference's chain of three linked members ("Glied 1 · 0x… ✓"), carrying real hashes of a sample task: the spec, the
 * input, and the receipt fields. The line fills node by node when it enters the view.
 */
const SPEC = { v: 1, kind: "spec", name: "Project-news summariser", service: "project-news-v1" };
const INPUT = { v: 1, kind: "input", service: "project-news-v1", sources: ["https://blog.ethereum.org/en/feed.xml"], points: 4, focus: [] };

export function Chain() {
  const links = [
    {
      icon: PenIcon,
      hash: hashJson(SPEC),
      title: "Write and test the task",
      text: "The creator describes one task, runs it on sample input, and sets a price per task, a delivery window and a review window.",
      href: "/studio",
      cta: "Open the studio",
    },
    {
      icon: LockIcon,
      hash: hashJson(INPUT),
      title: "Pay into an escrow for that task",
      text: "The customer pays the exact price. It waits in the desk contract for this one request, never pooled with other requests.",
      href: "/services",
      cta: "See the services",
    },
    {
      icon: ReceiptIcon,
      hash: hashJson({ v: 1, kind: "result", inputHash: hashJson(INPUT) }),
      title: "Accept, or get it back",
      text: "Delivered and accepted: the creator is paid. Declined, rejected in the review window or late: the customer is refunded. Each outcome gets a receipt id.",
      href: "/receipt",
      cta: "Read a receipt",
    },
  ];
  return (
    <div className="mt-16" data-chain="">
      <div className="chain">
        <span className="chain-line" aria-hidden="true" />
        {links.map((l, i) => (
          <div key={l.title} className="min-w-0">
            <div className={`hex ${i < 2 ? "on" : ""}`}>
              <l.icon size={22} />
            </div>
            <p className={`link-hash ${i < 2 ? "on" : ""}`}>
              Link {i + 1} · {l.hash.slice(0, 10)} ✓
            </p>
            <article className="card lift mt-6 overflow-hidden" data-reveal="" style={{ "--delay": `${i * 90}ms` } as React.CSSProperties}>
              <div className="p-6 sm:p-7">
                <h3 className="h3">{l.title}</h3>
                <p className="mt-3 text-[15px] leading-relaxed text-muted">{l.text}</p>
                <Link href={l.href} className="ulink mt-6">
                  {l.cta} <span className="arr">→</span>
                </Link>
              </div>
            </article>
          </div>
        ))}
      </div>
      <p className="mt-12 text-center text-[15px] text-muted" data-reveal="">
        Hashes above are real keccak256 values of a sample spec, input and result shape. A paid task anchors its own.
      </p>
    </div>
  );
}
