"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { SAMPLE_SOURCES } from "@/config/samples";
import { LISTING_BITS } from "@/lib/desk/bits";
import { fmtDuration, fmtUnits, toUnits } from "@/lib/desk/money";
import { splitFee } from "@/lib/desk/receipt";
import { canonical, hashJson } from "@/lib/summarise/canonical";
import { runSummary, storeBlob, type RunAnswer } from "@/lib/summarise/client";
import { specOf, SERVICE_ID } from "@/lib/summarise/service";
import { useDesk, type Mode } from "@/components/desk/useDesk";
import { ChainGate, ModeSwitch } from "@/components/desk/Parts";
import { ResultView } from "@/components/home/ResultView";
import { useWallet } from "@/components/wallet/WalletProvider";

/*
 * Creator side, the PK's order: write the task, test it on sample input, set the price, publish. The spec (name, task, input
 * help, the tested sample and the creator's own operating cost) is stored under its hash; the listing on chain carries that
 * hash, the price per task in USDG, the windows and the capacity. Same bounds as the contract (LISTING_BITS).
 */
const DELIVER = [300, 3600, 6 * 3600, 86_400, 3 * 86_400, 7 * 86_400];
const REVIEW = [3600, 12 * 3600, 86_400, 2 * 86_400, 7 * 86_400, 14 * 86_400];

export function StudioApp() {
  const [mode, setMode] = useState<Mode>("practice");
  const desk = useDesk(mode, "creator");
  const wallet = useWallet();
  const [step, setStep] = useState(1);
  const [name, setName] = useState("Project-news summariser");
  const [task, setTask] = useState("Reads up to five public pages or feeds of one project and returns short points, each with the link of the page it came from.");
  const [inputHelp, setInputHelp] = useState("One to five https links (RSS, Atom or a plain page), how many points, optional focus words.");
  const [cost, setCost] = useState("0.02");
  const [sample, setSample] = useState<string>(SAMPLE_SOURCES[1].url);
  const [test, setTest] = useState<RunAnswer | null>(null);
  const [testErr, setTestErr] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [price, setPrice] = useState("0.50");
  const [deliver, setDeliver] = useState(86_400);
  const [review, setReview] = useState(2 * 86_400);
  const [cap, setCap] = useState(5);
  const [done, setDone] = useState<string | null>(null);

  const spec = useMemo(
    () => specOf({ v: 1, kind: "spec", service: SERVICE_ID, name, task, inputHelp, costPerTask: Number(cost), sample: test ? { input: test.input, resultHash: test.resultHash, points: test.result.points.length } : null }),
    [name, task, inputHelp, cost, test],
  );
  const units = toUnits(price);
  const bits: string[] = [];
  if (units === null || units === 0n || units > 10n ** 30n) bits.push(LISTING_BITS[0].label);
  if (cap < 1 || cap > 1000) bits.push(LISTING_BITS[3].label);
  const split = units !== null && desk.feeBps !== null ? splitFee(units, desk.feeBps) : null;

  async function runTest() {
    setTesting(true);
    setTestErr(null);
    try {
      setTest(await runSummary({ sources: sample.split(/\s+/).filter(Boolean), points: 4, focus: [] }));
    } catch (e) {
      setTestErr(e instanceof Error ? e.message : "The test failed.");
    } finally {
      setTesting(false);
    }
  }

  async function publish() {
    if (!spec.ok || units === null || bits.length) return;
    setDone(null);
    const specText = canonical(spec.spec);
    const specHash = hashJson(spec.spec);
    if (mode === "chain") {
      try {
        await storeBlob(spec.spec);
      } catch (e) {
        desk.setError(e instanceof Error ? e.message : "The spec could not be stored.");
        return;
      }
    }
    const id = await desk.createListing({ price: units, deliverWindow: deliver, reviewWindow: review, maxOpen: cap, specHash, specText });
    if (id !== null) setDone(mode === "practice" ? `Practice listing #${id} is live on the practice desk.` : "Listing published on chain. It appears in Services once the block is read.");
  }

  return (
    <div className="wrap pb-28" data-testid="studio-app">
      <ModeSwitch mode={mode} setMode={setMode} />
      <ChainGate desk={desk} />
      <div className="steps-bar mt-8" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <i key={n} className={n <= step ? "on" : ""} />
        ))}
      </div>
      <div className="tabs" role="tablist" aria-label="Steps">
        {["1 Write the task", "2 Test it", "3 Price and publish"].map((t, i) => (
          <button key={t} type="button" role="tab" aria-selected={step === i + 1} onClick={() => setStep(i + 1)} data-testid={`studio-step-${i + 1}`}>
            {t}
          </button>
        ))}
      </div>
      {desk.error ? (
        <p className="note bad mt-6" role="alert">
          {desk.error}
        </p>
      ) : null}

      {step === 1 ? (
        <section className="panel mt-6 grid gap-4">
          <label className="field">
            <span>Name</span>
            <input className="inp" value={name} onChange={(e) => setName(e.target.value)} data-testid="studio-name" />
          </label>
          <label className="field">
            <span>The task, in your words (what one task does and returns)</span>
            <textarea className="inp" value={task} onChange={(e) => setTask(e.target.value)} />
          </label>
          <label className="field">
            <span>What the customer must provide</span>
            <input className="inp" value={inputHelp} onChange={(e) => setInputHelp(e.target.value)} />
          </label>
          <label className="field max-w-[280px]">
            <span>Your operating cost per task (USD, for your dashboard)</span>
            <input className="inp" value={cost} onChange={(e) => setCost(e.target.value)} inputMode="decimal" />
          </label>
          <p className="note">
            This version runs one service type: the project-news summariser. Your text describes it to customers; the work itself is done by the same open code (no language model).
          </p>
          {!spec.ok ? <p className="note warn">{spec.errors.join(" ")}</p> : null}
          <div>
            <button type="button" className="btn btn-mag btn-sm" onClick={() => setStep(2)} disabled={!spec.ok}>
              Next: test it
            </button>
          </div>
        </section>
      ) : null}

      {step === 2 ? (
        <section className="panel mt-6 grid gap-4">
          <label className="field">
            <span>Sample input (https links, one per line)</span>
            <textarea className="inp" value={sample} onChange={(e) => setSample(e.target.value)} data-testid="studio-sample" />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-mag btn-sm" onClick={runTest} disabled={testing} data-testid="studio-test">
              {testing ? "Running…" : "Run the test"}
            </button>
            {test ? (
              <button type="button" className="btn btn-out btn-sm" onClick={() => setStep(3)}>
                Next: price it
              </button>
            ) : null}
          </div>
          {testErr ? <p className="note bad">{testErr}</p> : null}
          {test ? (
            <div data-testid="studio-result">
              <ResultView result={test.result} resultHash={test.resultHash} />
              <p className="note good mt-4">This sample (its input and result hash) is saved in the listing spec, so customers see what one task returned.</p>
            </div>
          ) : null}
        </section>
      ) : null}

      {step === 3 ? (
        <section className="panel mt-6 grid gap-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="field">
              <span>Price per task (USDG)</span>
              <input className="inp" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" data-testid="studio-price" />
            </label>
            <label className="field">
              <span>Deliver within</span>
              <select className="inp" value={deliver} onChange={(e) => setDeliver(Number(e.target.value))}>
                {DELIVER.map((s) => (
                  <option key={s} value={s}>
                    {fmtDuration(s)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Review window</span>
              <select className="inp" value={review} onChange={(e) => setReview(Number(e.target.value))}>
                {REVIEW.map((s) => (
                  <option key={s} value={s}>
                    {fmtDuration(s)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Open tasks at once</span>
              <input className="inp" type="number" min={1} max={1000} value={cap} onChange={(e) => setCap(Number(e.target.value))} />
            </label>
          </div>
          <dl className="kv max-w-[520px]">
            <dt>You receive per accepted task</dt>
            <dd>{split ? `${fmtUnits(split.net)} USDG` : "—"}</dd>
            <dt>Platform fee</dt>
            <dd>{split ? `${fmtUnits(split.fee)} (${((desk.feeBps ?? 0) / 100).toFixed(2)} %)` : "—"}</dd>
            <dt>Your stated cost per task</dt>
            <dd>${Number(cost || 0).toFixed(2)}</dd>
            <dt>Spec hash</dt>
            <dd className="hashline">{spec.ok ? hashJson(spec.spec).slice(0, 18) + "…" : "—"}</dd>
          </dl>
          {bits.length ? <p className="note warn">{bits.join(", ")}</p> : null}
          {!test ? <p className="note warn">Run a test first (step 2): a listing should show what one task returns.</p> : null}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-mag" onClick={publish} disabled={!spec.ok || !test || bits.length > 0 || desk.busy !== null || (mode === "chain" && !wallet.address)} data-testid="studio-publish">
              {desk.busy ?? (mode === "practice" ? "Publish on the practice desk" : "Publish on chain")}
            </button>
            <Link href="/dashboard" className="btn btn-out btn-sm">
              Creator dashboard
            </Link>
          </div>
          {done ? (
            <p className="note good" data-testid="studio-done">
              {done}
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
