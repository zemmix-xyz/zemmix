import Link from "next/link";
import { ArrowRight, CheckIcon, ReceiptIcon } from "@/components/site/Icons";

/* The reference's split card (picture left, text right), here: where one payment goes, drawn as a flow. */
const BOXES = [
  { x: 20, y: 30, w: 150, t: "Customer", s: "pays the price" },
  { x: 185, y: 170, w: 150, t: "Escrow", s: "this request only" },
  { x: 360, y: 40, w: 150, t: "Creator", s: "price minus fee" },
  { x: 360, y: 170, w: 150, t: "Platform fee", s: "fixed, max 5 %" },
  { x: 360, y: 300, w: 150, t: "Refund", s: "100 % back" },
];

export function Split() {
  return (
    <div className="split" data-reveal="">
      <div className="relative min-h-[300px] border-b border-[var(--line)] p-6 md:border-b-0 md:border-r">
        <svg viewBox="0 0 520 420" className="h-auto w-full" aria-hidden="true">
          <defs>
            <linearGradient id="sp-g" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#d946ef" />
              <stop offset="1" stopColor="#8b5cf6" />
            </linearGradient>
          </defs>
          {BOXES.map((b) => (
            <g key={b.t}>
              <rect x={b.x} y={b.y} width={b.w} height="72" rx="16" fill="#0e0b13" stroke="rgba(255,255,255,.16)" />
              <text x={b.x + 16} y={b.y + 30} fill="#f5f6fa" fontSize="17" fontFamily="var(--font-disp)">
                {b.t}
              </text>
              <text x={b.x + 16} y={b.y + 52} fill="#a1a7bb" fontSize="12.5" fontFamily="var(--font-num)">
                {b.s}
              </text>
            </g>
          ))}
          <path d="M95 102 C95 160 150 206 185 206" stroke="url(#sp-g)" strokeWidth="2.5" fill="none" />
          <path d="M335 206 C350 206 340 76 360 76" stroke="url(#sp-g)" strokeWidth="2.5" fill="none" />
          <path d="M335 206 L360 206" stroke="#e3bf68" strokeWidth="2" fill="none" strokeDasharray="4 5" />
          <path d="M335 206 C350 206 340 336 360 336" stroke="rgba(255,255,255,.4)" strokeWidth="2" fill="none" strokeDasharray="6 6" />
          <text x="186" y="280" fill="#dcb4f2" fontSize="12" fontFamily="var(--font-num)">
            accepted or released: paid out
          </text>
          <text x="186" y="300" fill="#7d8296" fontSize="12" fontFamily="var(--font-num)">
            declined, rejected or late: refunded
          </text>
        </svg>
      </div>
      <div className="p-7 sm:p-10">
        <span className="btn-round" aria-hidden="true">
          <ReceiptIcon size={18} />
        </span>
        <h3 className="h2 mt-6 text-[clamp(30px,3.4vw,48px)]">
          One payment. <span className="grad">Three ways out,</span> each with a receipt.
        </h3>
        <p className="lead mt-5">
          The price waits in the contract for that one request. It leaves only through these outcomes, and every outcome writes a receipt id anyone can recompute.
        </p>
        <ul className="mt-6 grid gap-3 text-[15px]">
          {[
            "Accepted, or nobody objects before the review window ends: the creator is credited the price minus the fee.",
            "Declined by the creator, rejected by the customer in the review window, or not delivered in time: 100 % back to the customer.",
            "Credits are withdrawn by their owner, so a token that blocks one address cannot freeze anyone else's money.",
          ].map((t) => (
            <li key={t} className="flex gap-3">
              <span className="mt-1 text-[var(--mag)]">
                <CheckIcon size={15} />
              </span>
              <span className="text-muted">{t}</span>
            </li>
          ))}
        </ul>
        <Link href="/method" className="btn btn-out mt-8">
          Read the full rules <ArrowRight size={14} />
        </Link>
      </div>
    </div>
  );
}
