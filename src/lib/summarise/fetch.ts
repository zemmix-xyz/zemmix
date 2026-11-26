import "server-only";
import { lookup as dnsLookup } from "node:dns";
import https from "node:https";
import { isIP, type LookupFunction } from "node:net";
import { keccak256 } from "viem";
import { parseDoc, sniffKind, type ParsedDoc } from "./parse";
import type { SourceReport } from "./service";
import { isPublicIp } from "./ip";

export { isPublicIp };

/*
 * Fetches one public page for the summariser, refusing anything that could reach a private network:
 *   - https only, port 443, no credentials; redirects are followed by hand (at most 3), each hop checked again;
 *   - the host name is resolved ONCE, inside the connection itself (https.request `lookup`): every address the resolver
 *     returns must be public, and the socket connects to that exact checked address. There is no second resolution between
 *     the check and the connection, so DNS rebinding cannot swap in a private address. IP literals are checked before any
 *     request. The special ranges are in ./ip.ts (unit tested).
 *   - 8 s per request, 1.5 MB cap read as a stream, text content types only, no compression (identity).
 */

export const FETCH_TIMEOUT_MS = 8_000;
export const FETCH_MAX_BYTES = 1_500_000;
export const MAX_HOPS = 3;
const UA = "Mozilla/5.0 (compatible; ZemmixSummariser/1.0; +https://zemmix.xyz/method)";

type Resolver = (host: string, cb: (err: Error | null, addrs: { address: string; family: number }[]) => void) => void;

const systemResolver: Resolver = (host, cb) => dnsLookup(host, { all: true }, (err, addrs) => cb(err, err ? [] : addrs));

/** A net lookup that answers only with public addresses: any private answer fails the whole connection. */
export function safeLookup(resolve: Resolver = systemResolver): LookupFunction {
  return ((host: string, options: { all?: boolean } | number, cb: (...a: unknown[]) => void) => {
    const callback = typeof options === "function" ? (options as unknown as (...a: unknown[]) => void) : cb;
    const all = typeof options === "object" && options !== null && options.all === true;
    resolve(host, (err, addrs) => {
      if (err) return callback(err);
      if (addrs.length === 0) return callback(new Error("host has no address"));
      const bad = addrs.find((a) => !isPublicIp(a.address));
      if (bad) return callback(Object.assign(new Error("host resolves to a private address"), { code: "EPRIVATE" }));
      if (all) return callback(null, addrs.map((a) => ({ address: a.address, family: a.family })));
      return callback(null, addrs[0].address, addrs[0].family);
    });
  }) as LookupFunction;
}

export function checkUrl(url: URL) {
  if (url.protocol !== "https:") throw new Error("only https");
  if (url.username || url.password) throw new Error("credentials in link");
  if (url.port && url.port !== "443") throw new Error("non-standard port");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) {
    if (!isPublicIp(host)) throw new Error("private address");
  } else if (!host.includes(".") || /\.(local|internal|localhost|home|lan|arpa)$/i.test(host) || /^localhost$/i.test(host)) {
    throw new Error("not a public host name");
  }
}

type Hop = { status: number; location: string | null; type: string; body: Uint8Array };

function requestOnce(url: URL, resolve?: Resolver): Promise<Hop> {
  return new Promise((ok, fail) => {
    const req = https.request(
      url,
      {
        method: "GET",
        lookup: safeLookup(resolve),
        headers: { "user-agent": UA, accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/html;q=0.8, */*;q=0.1", "accept-encoding": "identity" },
        timeout: FETCH_TIMEOUT_MS,
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const location = typeof res.headers.location === "string" ? res.headers.location : null;
        const type = String(res.headers["content-type"] ?? "");
        if (status >= 300 && status < 400) {
          res.resume();
          return ok({ status, location, type, body: new Uint8Array() });
        }
        const chunks: Buffer[] = [];
        let n = 0;
        res.on("data", (c: Buffer) => {
          if (n >= FETCH_MAX_BYTES) return;
          const take = c.subarray(0, FETCH_MAX_BYTES - n);
          chunks.push(take);
          n += take.length;
          if (n >= FETCH_MAX_BYTES) res.destroy();
        });
        const done = () => ok({ status, location, type, body: new Uint8Array(Buffer.concat(chunks)) });
        res.on("end", done);
        res.on("close", done);
        res.on("error", (e) => (n > 0 ? done() : fail(e)));
      },
    );
    const killer = setTimeout(() => req.destroy(new Error("timed out")), FETCH_TIMEOUT_MS);
    req.on("timeout", () => req.destroy(new Error("timed out")));
    req.on("error", (e) => {
      clearTimeout(killer);
      fail(e);
    });
    req.on("close", () => clearTimeout(killer));
    req.end();
  });
}

/** `resolve` is for tests only (a fake resolver); production uses the system resolver inside the connection. */
export async function fetchSource(raw: string, resolve?: Resolver): Promise<{ doc: ParsedDoc | null; report: SourceReport }> {
  const report: SourceReport = { url: raw, finalUrl: raw, status: "error", kind: null, title: "", items: 0, bytes: 0, contentHash: null };
  try {
    let url = new URL(raw);
    let hop: Hop | null = null;
    for (let n = 0; n <= MAX_HOPS; n++) {
      checkUrl(url);
      hop = await requestOnce(url, resolve);
      if (hop.status >= 300 && hop.status < 400 && hop.location) {
        url = new URL(hop.location, url);
        hop = null;
        continue;
      }
      break;
    }
    if (!hop) throw new Error("too many redirects");
    report.finalUrl = url.toString();
    if (hop.status < 200 || hop.status >= 300) throw new Error(`HTTP ${hop.status}`);
    if (hop.type && !/(text|xml|html|rss|atom|json)/i.test(hop.type)) throw new Error(`not a text page (${hop.type.slice(0, 40)})`);
    const body = new TextDecoder("utf-8", { fatal: false }).decode(hop.body);
    report.bytes = hop.body.byteLength;
    report.contentHash = keccak256(hop.body);
    const doc = parseDoc(body, report.finalUrl, hop.type);
    report.kind = sniffKind(body, hop.type);
    report.title = doc.title.slice(0, 160);
    report.items = doc.items.length;
    report.status = "ok";
    return { doc, report };
  } catch (e) {
    report.error = e instanceof Error ? e.message.slice(0, 160) : "fetch failed";
    return { doc: null, report };
  }
}
