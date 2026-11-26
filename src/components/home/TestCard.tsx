"use client";

import { useState } from "react";
import { SAMPLE_SOURCES } from "@/config/samples";
import { runSummary, type RunAnswer } from "@/lib/summarise/client";
import { ResultView } from "@/components/home/ResultView";
import { FlaskIcon, ListIcon, ReceiptIcon, CodeIcon } from "@/components/site/Icons";

const ICONS = [ListIcon, CodeIcon, FlaskIcon, ReceiptIcon];

/*
 * The reference's three-step finder card, used for something real: pick a source, run the summariser (the server fetches the
 * page now), read the points with their links and the two hashes a paid task would anchor on chain.
 */
export function TestCard() {
  const [step, setStep] = useState(1);
  const [pick, setPick] = useState<string>(SAMPLE_SOURCES[0].id);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ans, setAns] = useState<RunAnswer | null>(null);
  const src = SAMPLE_SOURCES.find((s) => s.id === pick) ?? SAMPLE_SOURCES[0];

  async function run() {
    setBusy(true);
    setErr(null);
    setStep(2);
    try {
      setAns(await runSummary({ sources: [src.url], points: 4, focus: [] }));
      setStep(3);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "The run failed.");
      setStep(1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="term" data-testid="test-card">
      <div className="term-head">
        <span className="dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span>task-tester</span>
        <span>Step {step} of 3</span>
      </div>
      <div className="term-body">
        <div className="steps-bar" aria-hidden="true">
          {[1, 2, 3].map((n) => (
            <i key={n} className={n <= step ? "on" : ""} />
          ))}
        </div>
        {step !== 3 ? (
          <>
            <h3 className="h3 text-[24px]">Which project news should one task read?</h3>
            <p className="mt-2 text-[14px] text-muted">Pick a public source. The summariser fetches it now and returns points with their links.</p>
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {SAMPLE_SOURCES.map((s, i) => {
                const Ic = ICONS[i % ICONS.length];
                return (
                  <button key={s.id} type="button" className="opt" aria-pressed={pick === s.id} onClick={() => setPick(s.id)} data-testid={`sample-${s.id}`}>
                    <span className="ico">
                      <Ic size={18} />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-[family-name:var(--font-display)] text-[16px]">{s.label}</span>
                      <span className="mt-1 block text-[12.5px] leading-snug text-muted">
                        {s.kind} · {s.note}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            {err ? <p className="note bad mt-4">{err}</p> : null}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <span className="hashline">{src.url}</span>
              <button type="button" className="btn btn-mag btn-sm" onClick={run} disabled={busy} data-testid="run-sample">
                {busy ? "Reading the source…" : "Run one task"}
              </button>
            </div>
          </>
        ) : ans ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="h3 text-[22px]">{ans.result.points.length} points, each with its link</h3>
              <button type="button" className="btn btn-out btn-sm" onClick={() => setStep(1)}>
                Back
              </button>
            </div>
            <div className="mt-3 max-h-[360px] overflow-y-auto pr-1">
              <ResultView result={ans.result} resultHash={ans.resultHash} compact />
            </div>
          </>
        ) : null}
        <p className="mt-5 border-t border-[var(--line)] pt-4 text-[12.5px] leading-relaxed text-[var(--faint)]">
          A free test run. Sentences are copied from the source and picked by a fixed scoring rule; nothing is rewritten and nothing is checked for truth. Paid tasks use the same code.
        </p>
      </div>
    </div>
  );
}
