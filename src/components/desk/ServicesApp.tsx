"use client";

import { useMemo, useState } from "react";
import { SAMPLE_SOURCES } from "@/config/samples";
import { deskLive } from "@/config/contracts";
import { fmtUnits } from "@/lib/desk/money";
import { splitFee } from "@/lib/desk/receipt";
import { hashJson, canonical } from "@/lib/summarise/canonical";
import { cleanInput } from "@/lib/summarise/service";
import { storeBlob } from "@/lib/summarise/client";
import { useDesk, type ListingView, type Mode } from "@/components/desk/useDesk";
import { ChainGate, ListingCard, ModeSwitch, PracticeClock, RequestCard } from "@/components/desk/Parts";
import { Tag } from "@/components/site/Kicker";
import { useWallet } from "@/components/wallet/WalletProvider";

/*
 * Customer side: the listings, a request form for one task (sources, points, focus, date), the price with the fee split and
 * the contract's own pre-check, then pay. Paid requests follow below with their state and the customer's actions. In practice
 * mode the visitor can also play the creator's step on the same card.
 */
export function ServicesApp() {
  // Rendered only in the browser (ClientOnly): the URL can be read in the initial state.
  const [mode, setMode] = useState<Mode>(() => (new URLSearchParams(window.location.search).get("mode") === "chain" && deskLive() ? "chain" : "practice"));
  const desk = useDesk(mode, "customer");
  const wallet = useWallet();
  const [pick, setPick] = useState<ListingView | null>(null);
  const [sources, setSources] = useState<string>(SAMPLE_SOURCES[0].url);
  const [points, setPoints] = useState(5);
  const [focus, setFocus] = useState("");
  const [since, setSince] = useState("");
  const [info, setInfo] = useState<string | null>(null);

  const clean = useMemo(() => cleanInput({ sources: sources.split(/\s+/).filter(Boolean), points, focus, since: since || undefined }), [sources, points, focus, since]);
  const inputHash = clean.ok ? hashJson(clean.input) : null;

  async function submit() {
    if (!pick || !clean.ok || !inputHash) return;
    setInfo(null);
    if (mode === "practice") {
      desk.practice.keepFile(inputHash, canonical(clean.input));
    } else {
      try {
        await storeBlob(clean.input);
      } catch (e) {
        setInfo(e instanceof Error ? e.message : "The input could not be stored.");
        return;
      }
    }
    const id = await desk.pay(pick, inputHash);
    if (id !== null) {
      setInfo(mode === "practice" ? "Paid into the practice escrow. The creator's step is on the card below." : "Paid. The payment waits in the desk until the creator delivers.");
      setPick(null);
    }
  }

  const split = pick && desk.feeBps !== null ? splitFee(pick.price, desk.feeBps) : null;

  return (
    <div className="wrap pb-28" data-testid="services-app">
      <ModeSwitch mode={mode} setMode={setMode} />
      <ChainGate desk={desk} />
      <PracticeClock desk={desk} />
      {desk.error ? (
        <p className="note bad mt-6" role="alert" data-testid="desk-error">
          {desk.error}
        </p>
      ) : null}
      {info ? (
        <p className="note good mt-6" data-testid="desk-info">
          {info}
        </p>
      ) : null}

      <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {desk.listings.map((l) => (
          <ListingCard key={l.id} l={l} feeBps={desk.feeBps} mine={desk.mode === "chain" && !!wallet.address && l.creator.toLowerCase() === wallet.address.toLowerCase()} onRequest={() => setPick(l)} />
        ))}
        {desk.listings.length === 0 && desk.live ? <p className="note">{desk.loading ? "Reading listings…" : "No listings yet. A creator publishes one from the studio."}</p> : null}
      </div>

      {pick ? (
        <section className="panel mt-10" data-testid="request-form">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="h3 text-[26px]">Request: {pick.spec?.name ?? `listing #${pick.id}`}</h2>
            <button type="button" className="btn btn-out btn-sm" onClick={() => setPick(null)}>
              Close
            </button>
          </div>
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
            <div className="grid min-w-0 gap-4">
              <label className="field">
                <span>Sources (1–5 https links, one per line)</span>
                <textarea className="inp" value={sources} onChange={(e) => setSources(e.target.value)} data-testid="req-sources" />
              </label>
              <div className="flex flex-wrap gap-2">
                {SAMPLE_SOURCES.map((s) => (
                  <button key={s.id} type="button" className="badge" onClick={() => setSources((cur) => (cur.includes(s.url) ? cur : `${cur.trim()}\n${s.url}`.trim()))}>
                    + {s.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="field">
                  <span>Points</span>
                  <input className="inp" type="number" min={3} max={10} value={points} onChange={(e) => setPoints(Number(e.target.value))} />
                </label>
                <label className="field">
                  <span>Focus words</span>
                  <input className="inp" value={focus} placeholder="upgrade, grants" onChange={(e) => setFocus(e.target.value)} />
                </label>
                <label className="field">
                  <span>Only since</span>
                  <input className="inp" type="date" value={since} onChange={(e) => setSince(e.target.value)} />
                </label>
              </div>
              {!clean.ok ? <p className="note warn">{clean.errors.join(" ")}</p> : null}
            </div>
            <div className="min-w-0">
              <dl className="kv">
                <dt>Price</dt>
                <dd>{fmtUnits(pick.price)} USDG</dd>
                <dt>Creator gets</dt>
                <dd>{split ? fmtUnits(split.net) : "—"}</dd>
                <dt>Platform fee</dt>
                <dd>{split ? `${fmtUnits(split.fee)} (${((desk.feeBps ?? 0) / 100).toFixed(2)} %)` : "—"}</dd>
                <dt>Input hash</dt>
                <dd className="hashline">{inputHash ? `${inputHash.slice(0, 18)}…` : "—"}</dd>
                <dt>Listing version</dt>
                <dd>v{pick.version}</dd>
              </dl>
              <p className="mt-4 text-[13px] leading-relaxed text-muted">
                You pay exactly the price; the contract refuses if the listing changed after you read it. If the result is not delivered in time, or you reject it inside the review window, the full price comes back.
              </p>
              <button type="button" className="btn btn-mag mt-5 w-full" disabled={!clean.ok || desk.busy !== null || (desk.mode === "chain" && !wallet.address)} onClick={submit} data-testid="pay">
                {desk.busy ?? `Pay ${fmtUnits(pick.price)} ${desk.mode === "practice" ? "play USDG" : "USDG"}`}
              </button>
              {desk.mode === "chain" ? <p className="mt-2 text-[12px] text-[var(--faint)]">Two wallet prompts when the allowance is short: approve exactly the price, then pay.</p> : null}
            </div>
          </div>
        </section>
      ) : null}

      <section className="mt-14">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="h3 text-[26px]">Your requests</h2>
          {desk.mode === "practice" ? <Tag kind="sample" /> : <Tag kind="live" />}
        </div>
        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {desk.requests.length === 0 ? <p className="note">No requests yet.</p> : null}
          {desk.requests.map((r) => (
            <RequestCard key={r.id} r={r} desk={desk} role="customer" both={desk.mode === "practice"} />
          ))}
        </div>
        {desk.credit > 0n ? (
          <div className="note good mt-6 flex flex-wrap items-center justify-between gap-3" data-testid="credit">
            <span>Refunds credited to you: {fmtUnits(desk.credit)} USDG</span>
            <button type="button" className="btn btn-mag btn-sm" onClick={desk.withdraw} disabled={desk.busy !== null} data-testid="withdraw">
              Withdraw
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
