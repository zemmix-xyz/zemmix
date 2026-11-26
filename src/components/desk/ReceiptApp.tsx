"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CHAIN, explorerTx, shortAddress } from "@/config/brand";
import { deskLive, CONTRACTS } from "@/config/contracts";
import { OUTCOME } from "@/lib/desk/bits";
import { fmtTime, fmtUnits } from "@/lib/desk/money";
import { receiptIdOf } from "@/lib/desk/receipt";
import { usePractice } from "@/lib/desk/usePractice";
import { PRACTICE_TOKEN } from "@/lib/desk/practice";
import { hashText } from "@/lib/summarise/canonical";
import type { TaskResult } from "@/lib/summarise/service";
import { ResultView } from "@/components/home/ResultView";
import { StatusBadge } from "@/components/desk/Parts";
import { Tag } from "@/components/site/Kicker";

/*
 * A payment receipt: who paid whom, how much, the fee, the outcome, and the receipt id the contract stored, recomputed here from
 * the same facts. On chain it also lists every event of the request with its transaction, and checks the result file against
 * its hash. Practice receipts come from this browser's practice desk.
 */
type ChainReceipt = {
  request: { id: number; listingId: number; status: string; customer: string; creator: string; token: string; amount: string; feeBps: number; paidAt: number; closedAt: number; inputHash: string; resultHash: string; receipt: string };
  events: { name: string; block: number; tx: string; args: Record<string, string> }[];
  recomputed: string | null;
  matches: boolean | null;
  coverage: { fromBlock: number; toBlock: number; gaps: [number, number][] };
  result: { stored: boolean; text: string | null };
};

export function ReceiptApp() {
  // The query (?practice=N or ?id=N) is the default selection; a lookup or a click overrides it.
  const sp = useSearchParams();
  const qp = Number(sp.get("practice")) > 0 ? Number(sp.get("practice")) : null;
  const qi = !qp && Number(sp.get("id")) > 0 ? Number(sp.get("id")) : null;
  const [pick, setPick] = useState<{ practice: number | null; chain: number | null } | null>(null);
  const practiceId = pick ? pick.practice : qp;
  const chainId = pick ? pick.chain : qi;
  const setPracticeId = (n: number | null) => setPick({ practice: n, chain: null });
  const setChainId = (n: number | null) => setPick({ practice: null, chain: n });
  const [q, setQ] = useState(() => (qi ? String(qi) : ""));
  const [data, setData] = useState<ChainReceipt | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [doneId, setDoneId] = useState<number | null>(null);
  const loading = chainId !== null && doneId !== chainId;
  const practice = usePractice();

  useEffect(() => {
    if (!chainId) return;
    let dead = false;
    fetch(`/api/receipt?id=${chainId}`)
      .then((r) => r.json())
      .then((j) => {
        if (dead) return;
        if (j.error) setErr(j.error);
        else if (j.deployed === false) setErr("The desk contract is not deployed yet: there are no on-chain receipts. Practice receipts are listed below.");
        else {
          setErr(null);
          setData(j as ChainReceipt);
        }
      })
      .catch(() => !dead && setErr("The receipt could not be read just now."))
      .finally(() => !dead && setDoneId(chainId));
    return () => {
      dead = true;
    };
  }, [chainId]);

  const pReq = practiceId && practice.desk ? practice.desk.requests[practiceId - 1] : null;
  const closedPractice = practice.desk?.requests.filter((r) => !["Paid", "Delivered"].includes(r.status)) ?? [];

  return (
    <div className="wrap pb-28" data-testid="receipt-app">
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const n = Number(q);
          if (Number.isInteger(n) && n > 0) {
            setPracticeId(null);
            setData(null);
            setChainId(n);
          }
        }}
      >
        <label className="field w-[220px]">
          <span>On-chain request number</span>
          <input className="inp" value={q} onChange={(e) => setQ(e.target.value)} inputMode="numeric" placeholder="e.g. 1" data-testid="receipt-id" />
        </label>
        <button type="submit" className="btn btn-mag btn-sm" disabled={!deskLive()}>
          Read the receipt
        </button>
        {!deskLive() ? <span className="text-[13px] text-muted">The desk is not deployed yet; practice receipts below.</span> : null}
      </form>
      {loading ? <p className="note mt-6">Reading the request and its events…</p> : null}
      {err ? <p className="note warn mt-6">{err}</p> : null}

      {data ? <ChainReceiptView d={data} /> : null}
      {pReq ? (
        <PracticeReceipt
          r={pReq}
          resultText={practice.files[pReq.resultHash.toLowerCase()] ?? null}
        />
      ) : null}

      <section className="mt-12">
        <h2 className="h3 text-[22px]">Practice receipts in this browser</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {closedPractice.length === 0 ? <p className="note">None yet. Finish a practice task in Services.</p> : null}
          {closedPractice.map((r) => (
            <button key={r.id} type="button" className="badge" onClick={() => { setData(null); setPracticeId(r.id); }} data-testid={`practice-receipt-${r.id}`}>
              Request #{r.id} · {r.status}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <table className="spec mt-5">
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k}>
            <th>{k}</th>
            <td>{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function PracticeReceipt({ r, resultText }: { r: NonNullable<ReturnType<typeof usePractice>["desk"]>["requests"][number]; resultText: string | null }) {
  const recomputed = receiptIdOf({ requestId: BigInt(r.id), listingId: BigInt(r.listingId), customer: r.customer, creator: r.creator, token: PRACTICE_TOKEN, gross: r.amount, fee: r.fee, net: r.net, inputHash: r.inputHash, resultHash: r.resultHash, outcome: r.outcome });
  const result = resultText && hashText(resultText).toLowerCase() === r.resultHash.toLowerCase() ? (JSON.parse(resultText) as TaskResult) : null;
  return (
    <section className="card mt-8 p-6 sm:p-8" data-testid="practice-receipt">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="h3 text-[26px]">Receipt · practice request #{r.id}</h2>
        <span className="flex gap-2">
          <Tag kind="sample" />
          <StatusBadge status={r.status} />
        </span>
      </div>
      <Facts
        rows={[
          ["Outcome", OUTCOME[r.outcome] ?? "Open"],
          ["Paid", `${fmtUnits(r.amount)} play USDG at ${fmtTime(r.paidAt)}`],
          ["Creator credited", fmtUnits(r.net)],
          ["Platform fee", fmtUnits(r.fee)],
          ["Closed", fmtTime(r.closedAt)],
          ["Input hash", <span key="i" className="hashline">{r.inputHash}</span>],
          ["Result hash", <span key="r" className="hashline">{r.resultHash}</span>],
          ["Receipt id", <span key="x" className="hashline">{r.receipt}</span>],
          ["Recomputed", <span key="y" className="hashline">{recomputed === r.receipt ? "✓ matches" : "✗ differs"}</span>],
        ]}
      />
      {result ? (
        <div className="mt-6">
          <ResultView result={result} resultHash={r.resultHash} compact />
        </div>
      ) : null}
    </section>
  );
}

function ChainReceiptView({ d }: { d: ChainReceipt }) {
  const r = d.request;
  const outcome = d.events.find((e) => e.name === "TaskSettled" || e.name === "TaskRefunded");
  const result = d.result.text && hashText(d.result.text).toLowerCase() === r.resultHash.toLowerCase() ? (JSON.parse(d.result.text) as TaskResult) : null;
  const json = JSON.stringify({ chain: CHAIN.id, desk: CONTRACTS.desk, ...d, result: undefined }, null, 2);
  return (
    <section className="card mt-8 p-6 sm:p-8" data-testid="chain-receipt">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="h3 text-[26px]">Receipt · request #{r.id}</h2>
        <span className="flex gap-2">
          <Tag kind="live" />
          <StatusBadge status={r.status} />
        </span>
      </div>
      <Facts
        rows={[
          ["Outcome", outcome ? OUTCOME[Number(outcome.args.outcome)] : "Open (no receipt yet)"],
          ["Customer", <span key="c" className="hashline">{r.customer}</span>],
          ["Creator", <span key="k" className="hashline">{r.creator}</span>],
          ["Paid", `${fmtUnits(r.amount)} USDG at ${fmtTime(r.paidAt)}`],
          ["Creator credited", outcome?.args.net ? fmtUnits(outcome.args.net) : "—"],
          ["Platform fee", outcome?.args.fee ? fmtUnits(outcome.args.fee) : "—"],
          ["Input hash", <span key="i" className="hashline">{r.inputHash}</span>],
          ["Result hash", <span key="r" className="hashline">{r.resultHash}</span>],
          ["Receipt id (contract)", <span key="x" className="hashline">{r.receipt}</span>],
          ["Recomputed here", <span key="y" className="hashline" data-testid="receipt-match">{d.matches === null ? "not closed yet" : d.matches ? "✓ matches" : "✗ differs"}</span>],
        ]}
      />
      <h3 className="mt-8 font-[family-name:var(--font-display)] text-[18px]">Events</h3>
      <div className="rowlist mt-3">
        {d.events.map((e) => (
          <div key={e.tx + e.name} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[13px]">
            <span className="mono">{e.name}</span>
            <span className="mono text-muted">block {e.block.toLocaleString("en-US")}</span>
            <a className="elink mono" href={explorerTx(e.tx)} target="_blank" rel="noreferrer">
              {shortAddress(e.tx, 10, 8)}
            </a>
          </div>
        ))}
      </div>
      {d.coverage.gaps.length ? <p className="note warn mt-3">Some blocks could not be read ({d.coverage.gaps.length} gaps); events may be missing.</p> : null}
      {result ? (
        <div className="mt-6">
          <h3 className="font-[family-name:var(--font-display)] text-[18px]">Result (hash checked)</h3>
          <ResultView result={result} resultHash={r.resultHash} compact />
        </div>
      ) : /^0x0{64}$/.test(r.resultHash) ? null : (
        <p className="note warn mt-6">The result file is not stored on this site (or expired). The hash on chain still identifies it.</p>
      )}
      <a className="btn btn-out btn-sm mt-6" href={`data:application/json;charset=utf-8,${encodeURIComponent(json)}`} download={`zemmix-receipt-${r.id}.json`}>
        Download JSON
      </a>
    </section>
  );
}
