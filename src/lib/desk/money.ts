/* USDG has 6 decimals. Amounts are bigints in base units everywhere; these helpers parse and print them. */
export const DEC = 6;

export function toUnits(text: string): bigint | null {
  const t = text.trim();
  if (!/^\d{1,12}(\.\d{0,6})?$/.test(t)) return null;
  const [w, f = ""] = t.split(".");
  return BigInt(w) * 10n ** BigInt(DEC) + BigInt((f + "000000").slice(0, DEC));
}

export function fmtUnits(v: bigint | string | number | null | undefined, max = 2): string {
  if (v === null || v === undefined) return "—";
  const b = BigInt(v);
  const neg = b < 0n;
  const a = neg ? -b : b;
  const w = a / 10n ** BigInt(DEC);
  const f = (a % 10n ** BigInt(DEC)).toString().padStart(DEC, "0");
  let frac = f.slice(0, Math.max(max, 2));
  const rest = f.slice(frac.length);
  if (/[1-9]/.test(rest)) frac = f.replace(/0+$/, "");
  frac = frac.replace(/0+$/, "").padEnd(2, "0");
  return `${neg ? "-" : ""}${w.toLocaleString("en-US")}.${frac}`;
}

export function fmtDuration(seconds: number): string {
  if (seconds <= 0) return "0 s";
  const d = Math.floor(seconds / 86_400);
  const h = Math.floor((seconds % 86_400) / 3_600);
  const m = Math.floor((seconds % 3_600) / 60);
  if (d) return `${d} d${h ? ` ${h} h` : ""}`;
  if (h) return `${h} h${m ? ` ${m} min` : ""}`;
  return `${Math.max(1, m)} min`;
}

export function fmtTime(unix: number): string {
  if (!unix) return "—";
  return new Date(unix * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC";
}
