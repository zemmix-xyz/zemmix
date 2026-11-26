"use client";

import { useCallback, useState } from "react";
import { storageKey } from "@/config/storage";
import { PRACTICE_PRICE_USDG } from "@/config/samples";
import { createListing, loadDesk, newDesk, PRACTICE_CREATOR, saveDesk, type PDesk } from "./practice";
import { hashJson } from "@/lib/summarise/canonical";

/*
 * The practice desk lives in this browser (localStorage), with a practice clock: now + an offset the visitor can move forward to
 * pass a deadline. It starts with the example listing (#1, the summariser at the practice price). Results and inputs of
 * practice tasks are kept with it, keyed by hash.
 */
const KEY = storageKey("practice", "v1");
const CLOCK = storageKey("practice", "clock");
const FILES = storageKey("practice", "files");

export const EXAMPLE_SPEC = {
  v: 1 as const,
  kind: "spec" as const,
  service: "project-news-v1",
  name: "Project-news summariser",
  task: "Reads up to five public pages or feeds of one project and returns 3 to 10 short points, each with the link of the page it came from.",
  inputHelp: "One to five https links (RSS, Atom or a plain page), how many points, optional focus words.",
  sample: null,
  costPerTask: 0.02,
};

function seed(): PDesk {
  const d = newDesk(100);
  const price = BigInt(Math.round(Number(PRACTICE_PRICE_USDG) * 1e6));
  createListing(d, PRACTICE_CREATOR, { price, deliverWindow: 86_400, reviewWindow: 172_800, maxOpen: 5, specHash: hashJson(EXAMPLE_SPEC) }, Math.floor(Date.now() / 1000));
  return d;
}

function readFiles(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(FILES) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

export function usePractice() {
  // Rendered only in the browser (ClientOnly), so localStorage is read once in the initial state.
  const [desk, setDesk] = useState<PDesk | null>(() => {
    try {
      return loadDesk(localStorage.getItem(KEY)) ?? seed();
    } catch {
      return seed();
    }
  });
  const [offset, setOffset] = useState(() => {
    try {
      return Number(localStorage.getItem(CLOCK) ?? 0) || 0;
    } catch {
      return 0;
    }
  });
  const [files, setFiles] = useState<Record<string, string>>(() => readFiles());
  const now = useCallback(() => Math.floor(Date.now() / 1000) + offset, [offset]);
  const commit = useCallback((d: PDesk) => {
    const copy = loadDesk(saveDesk(d)) as PDesk;
    setDesk(copy);
    try {
      localStorage.setItem(KEY, saveDesk(copy));
    } catch {
      // storage full or blocked: the session still works in memory
    }
  }, []);
  const mutate = useCallback(
    <T,>(fn: (d: PDesk) => T): T | null => {
      if (!desk) return null;
      const d = loadDesk(saveDesk(desk)) as PDesk;
      const out = fn(d);
      commit(d);
      return out;
    },
    [desk, commit],
  );
  const advance = useCallback(
    (seconds: number) => {
      const next = offset + seconds;
      setOffset(next);
      try {
        localStorage.setItem(CLOCK, String(next));
      } catch {}
    },
    [offset],
  );
  const keepFile = useCallback((hash: string, text: string) => {
    setFiles((f) => {
      const next = { ...f, [hash.toLowerCase()]: text };
      // Keep the newest 60 files.
      const keys = Object.keys(next);
      if (keys.length > 60) delete next[keys[0]];
      try {
        localStorage.setItem(FILES, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);
  const reset = useCallback(() => {
    const d = seed();
    commit(d);
    setOffset(0);
    try {
      localStorage.removeItem(CLOCK);
      localStorage.removeItem(FILES);
    } catch {}
    setFiles({});
  }, [commit]);
  return { desk, now, offset, mutate, advance, reset, files, keepFile };
}
