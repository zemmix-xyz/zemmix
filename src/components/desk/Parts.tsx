"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CHAIN, shortAddress } from "@/config/brand";
import { deskLive } from "@/config/contracts";
import { ACTION } from "@/lib/desk/bits";
import { fmtDuration, fmtTime, fmtUnits } from "@/lib/desk/money";
import { splitFee } from "@/lib/desk/receipt";
import { fetchBlob, runSummary, storeBlob } from "@/lib/summarise/client";
import { hashText } from "@/lib/summarise/canonical";
import { canonical } from "@/lib/summarise/canonical";
import type { TaskInput, TaskResult } from "@/lib/summarise/service";
import { ResultView } from "@/components/home/ResultView";
import type { ListingView, Mode, RequestView, useDesk } from "@/components/desk/useDesk";
import { useWalletModal } from "@/components/wallet/WalletButton";
import { useWallet } from "@/components/wallet/WalletProvider";

type Desk = ReturnType<typeof useDesk>;

/* Practice / On chain switch. On chain is offered only once the desk contract is configured. */
export function ModeSwitch({ mode, setMode }: { mode: Mode; setMode: (m: Mode) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="tabs" role="tablist" aria-label="Desk">
        <button type="button" role="tab" aria-selected={mode === "practice"} onClick={() => setMode("practice")} data-testid="mode-practice">
          Practice desk
        </button>
        <button type="button" role="tab" aria-selected={mode === "chain"} onClick={() => setMode("chain")} data-testid="mode-chain">
          On chain
        </button>
      </div>
      <span className="text-[13px] text-muted">
        {mode === "practice" ? "Play money in this browser, same rules as the contract." : deskLive() ? `${CHAIN.name}; your wallet signs each step.` : "The desk contract is not deployed yet."}
      </span>
    </div>
  );
}

export function ChainGate({ desk }: { desk: Desk }) {
  const wallet = useWallet();
  const { open } = useWalletModal();
  if (desk.mode !== "chain") return null;
  if (!deskLive())
    return (
      <p className="note warn mt-6" data-testid="chain-gate">
        ZemmixTaskDesk is built and tested but not deployed on {CHAIN.name} yet, so there is nothing to read or pay on chain. Use the practice desk: it runs the same rules.
      </p>
    );
  if (!wallet.address)
    return (
      <div className="note mt-6 flex flex-wrap items-center justify-between gap-3">
        <span>Connect a wallet to see your own requests and to pay. Listings are readable without one.</span>
        <button type="button" className="btn btn-mag btn-sm" onClick={open}>
          Connect
        </button>
      </div>
    );
  if (!wallet.onChain)
    return (
      <div className="note warn mt-6 flex flex-wrap items-center justify-between gap-3">
        <span>The wallet is on another network.</span>
        <button type="button" className="btn btn-out btn-sm" onClick={wallet.switchNetwork}>
          Switch to {CHAIN.name}
        </button>
      </div>
    );
  return null;
}

export function StatusBadge({ status }: { status: string }) {
  const cls = status === "Paid" ? "mag" : status === "Delivered" ? "gold" : status === "Accepted" || status === "Released" ? "proto" : "bad";
  const words: Record<string, string> = { Paid: "Paid, in escrow", Delivered: "Delivered, in review", Accepted: "Accepted", Released: "Released", Declined: "Declined, refunded", Rejected: "Rejected, refunded", Refunded: "Late, refunded" };
  return (
    <span className={`badge ${cls}`} data-testid="status-badge">
      {words[status] ?? status}
    </span>
  );
}

export function ListingCard({ l, feeBps, onRequest, mine = false, children }: { l: ListingView; feeBps: number | null; onRequest?: () => void; mine?: boolean; children?: React.ReactNode }) {
  const split = feeBps !== null ? splitFee(l.price, feeBps) : null;
  return (
    <article className="card flex flex-col p-5 sm:p-6" data-testid={`listing-${l.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="badge mag">Listing #{l.id}</span>
        <span className="flex gap-2">
          {l.paused ? <span className="badge bad">Paused</span> : null}
          <span className="badge">v{l.version}</span>
        </span>
      </div>
      <h3 className="h3 mt-4">{l.spec?.name ?? "Listing without a stored spec"}</h3>
      <p className="mt-2 text-[14.5px] leading-snug text-muted">{l.spec?.task ?? `Spec hash ${shortAddress(l.specHash, 10, 8)}. The text is not stored here; ask the creator for it.`}</p>
      <table className="spec mt-4">
        <tbody>
          <tr>
            <th>Price / task</th>
            <td>{fmtUnits(l.price)} USDG</td>
          </tr>
          {split ? (
            <tr>
              <th>Creator gets</th>
              <td>
                {fmtUnits(split.net)} (fee {(feeBps! / 100).toFixed(2)} %)
              </td>
            </tr>
          ) : null}
          <tr>
            <th>Delivery</th>
            <td>within {fmtDuration(l.deliverWindow)}</td>
          </tr>
          <tr>
            <th>Review</th>
            <td>{fmtDuration(l.reviewWindow)} after delivery</td>
          </tr>
          <tr>
            <th>Open now</th>
            <td>
              {l.open} of {l.maxOpen}
            </td>
          </tr>
          <tr>
            <th>Record</th>
            <td>
              {l.paid} paid · {l.settled} settled · {l.refunded} refunded ({l.rejected} rejected)
            </td>
          </tr>
          <tr>
            <th>Creator</th>
            <td className="mono text-[12.5px]">{shortAddress(l.creator, 8, 6)}</td>
          </tr>
        </tbody>
      </table>
      {children}
      {onRequest ? (
        <div className="mt-auto pt-5">
          <button type="button" className="btn btn-mag btn-sm w-full" onClick={onRequest} disabled={l.paused || mine} data-testid={`request-${l.id}`}>
            {mine ? "Your own listing" : l.paused ? "Paused" : "Request this task"}
          </button>
        </div>
      ) : null}
    </article>
  );
}

/** Finds a stored file by hash: the practice files in this browser, else the site's content-addressed store. Checks the hash. */
async function loadFile<T>(desk: Desk, hash: string): Promise<T | null> {
  if (desk.mode === "practice") {
    const t = desk.practice.files[hash.toLowerCase()];
    if (!t || hashText(t).toLowerCase() !== hash.toLowerCase()) return null;
    return JSON.parse(t) as T;
  }
  const v = await fetchBlob<T>(hash);
  if (!v) return null;
  return hashText(canonical(v)).toLowerCase() === hash.toLowerCase() ? v : null;
}

/** One request with what its viewer may do now. The creator's "run and deliver" uses the real summariser. */
export function RequestCard({ r, desk, role, both = false }: { r: RequestView; desk: Desk; role: "customer" | "creator"; both?: boolean }) {
  const asCreator = role === "creator" || both;
  const asCustomer = role === "customer" || both;
  const [result, setResult] = useState<TaskResult | null>(null);
  const [input, setInput] = useState<TaskInput | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const now = desk.now();
  const busy = desk.busy !== null;
  const zero = /^0x0{64}$/.test(r.resultHash);

  useEffect(() => {
    let dead = false;
    loadFile<TaskInput>(desk, r.inputHash).then((v) => !dead && setInput(v));
    if (!zero) loadFile<TaskResult>(desk, r.resultHash).then((v) => !dead && setResult(v));
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r.inputHash, r.resultHash, desk.mode, desk.practice.files]);

  async function runAndDeliver() {
    setNote(null);
    if (!input) return setNote("The task input is not available here (never stored, or expired). Decline the request so the customer is refunded.");
    try {
      setNote("Running the summariser on the customer's sources…");
      const ans = await runSummary({ sources: input.sources, points: input.points, focus: input.focus, since: input.since });
      const text = canonical(ans.result);
      if (desk.mode === "practice") desk.practice.keepFile(ans.resultHash, text);
      else await storeBlob(ans.result);
      setNote(null);
      await desk.act(r.id, ACTION.deliver, ans.resultHash);
    } catch (e) {
      setNote(e instanceof Error ? e.message : "The run failed.");
    }
  }

  const overdue = r.status === "Paid" && now > r.deliverBy;
  const reviewOver = r.status === "Delivered" && now > r.reviewBy;
  const split = splitFee(r.amount, r.feeBps);
  return (
    <article className="panel" data-testid={`req-${r.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="mono text-[13px] text-muted">Request #{r.id}</span>
          <span className="badge">Listing #{r.listingId}</span>
        </div>
        <StatusBadge status={r.status} />
      </div>
      <dl className="kv mt-4">
        <dt>Paid</dt>
        <dd>
          {fmtUnits(r.amount)} USDG · {fmtTime(r.paidAt)}
        </dd>
        <dt>Creator gets / fee</dt>
        <dd>
          {fmtUnits(split.net)} / {fmtUnits(split.fee)}
        </dd>
        {r.status === "Paid" ? (
          <>
            <dt>Deliver by</dt>
            <dd>
              {fmtTime(r.deliverBy)} {overdue ? "(passed)" : `(in ${fmtDuration(r.deliverBy - now)})`}
            </dd>
          </>
        ) : null}
        {r.status === "Delivered" ? (
          <>
            <dt>Review until</dt>
            <dd>
              {fmtTime(r.reviewBy)} {reviewOver ? "(passed)" : `(in ${fmtDuration(r.reviewBy - now)})`}
            </dd>
          </>
        ) : null}
        <dt>Input</dt>
        <dd className="hashline">{shortAddress(r.inputHash, 10, 8)}</dd>
        {!zero ? (
          <>
            <dt>Result</dt>
            <dd className="hashline">{shortAddress(r.resultHash, 10, 8)}</dd>
          </>
        ) : null}
      </dl>
      {input ? <p className="mt-3 text-[13px] text-muted">Sources: {input.sources.map((s) => s.replace(/^https:\/\//, "")).join(", ")}</p> : null}
      {result ? (
        <details className="mt-4" open={asCustomer && r.status === "Delivered"}>
          <summary className="cursor-pointer text-[14px] text-[var(--lilac)]">Result: {result.points.length} points (hash checked)</summary>
          <div className="mt-3">
            <ResultView result={result} resultHash={r.resultHash} compact />
          </div>
        </details>
      ) : !zero ? (
        <p className="note warn mt-4">The result file is not available here. Its hash is on chain; ask the creator for the file and compare.</p>
      ) : null}
      {note ? <p className="note mt-4">{note}</p> : null}
      <div className="mt-5 flex flex-wrap gap-2">
        {asCreator && r.status === "Paid" && !overdue ? (
          <>
            <button type="button" className="btn btn-mag btn-sm" disabled={busy} onClick={runAndDeliver} data-testid={`deliver-${r.id}`}>
              {both ? "Creator's step: run and deliver" : "Run the task and deliver"}
            </button>
            <button type="button" className="btn btn-out btn-sm" disabled={busy} onClick={() => desk.act(r.id, ACTION.decline, undefined, "declined")} data-testid={`decline-${r.id}`}>
              Decline (refund)
            </button>
          </>
        ) : null}
        {asCustomer && r.status === "Delivered" && !reviewOver ? (
          <>
            <button type="button" className="btn btn-mag btn-sm" disabled={busy} onClick={() => desk.act(r.id, ACTION.accept)} data-testid={`accept-${r.id}`}>
              Accept and release payment
            </button>
            <button type="button" className="btn btn-out btn-sm" disabled={busy} onClick={() => desk.act(r.id, ACTION.reject, undefined, "rejected")} data-testid={`reject-${r.id}`}>
              Reject (refund)
            </button>
          </>
        ) : null}
        {asCustomer && r.status === "Delivered" && reviewOver ? (
          <button type="button" className="btn btn-mag btn-sm" disabled={busy} onClick={() => desk.act(r.id, ACTION.accept)}>
            Accept
          </button>
        ) : null}
        {reviewOver ? (
          <button type="button" className="btn btn-out btn-sm" disabled={busy} onClick={() => desk.act(r.id, ACTION.release)} data-testid={`release-${r.id}`}>
            Release (review window over)
          </button>
        ) : null}
        {overdue ? (
          <button type="button" className="btn btn-out btn-sm" disabled={busy} onClick={() => desk.act(r.id, ACTION.refundLate)} data-testid={`refund-${r.id}`}>
            Refund (not delivered in time)
          </button>
        ) : null}
        {!["Paid", "Delivered"].includes(r.status) ? (
          <Link className="btn btn-out btn-sm" href={desk.mode === "practice" ? `/receipt?practice=${r.id}` : `/receipt?id=${r.id}`} data-testid={`receipt-link-${r.id}`}>
            Receipt
          </Link>
        ) : null}
      </div>
    </article>
  );
}

/** Practice clock controls (move time forward to pass a deadline). */
export function PracticeClock({ desk }: { desk: Desk }) {
  if (desk.mode !== "practice") return null;
  return (
    <div className="note mt-6 flex flex-wrap items-center justify-between gap-3" data-testid="practice-clock">
      <span>
        Practice clock: {fmtTime(desk.practice.now())}
        {desk.practice.offset ? ` (+${fmtDuration(desk.practice.offset)})` : ""} · balance {fmtUnits(desk.balance)} play USDG
      </span>
      <span className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-out btn-sm" onClick={() => desk.practice.advance(3600)} data-testid="clock-hour">
          +1 hour
        </button>
        <button type="button" className="btn btn-out btn-sm" onClick={() => desk.practice.advance(86_400 * 3)} data-testid="clock-3d">
          +3 days
        </button>
        <button type="button" className="btn btn-out btn-sm" onClick={desk.practice.reset} data-testid="clock-reset">
          Reset practice
        </button>
      </span>
    </div>
  );
}
