import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchSource, isPublicIp, safeLookup } from "./fetch";
import { v6Groups } from "./ip";

test("private, loopback, link-local, CGNAT, metadata and reserved IPv4 are refused", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "100.127.255.255", "0.0.0.0", "0.1.2.3", "224.0.0.1", "255.255.255.255", "198.18.0.1", "198.19.255.1", "192.0.2.1", "192.0.0.8"]) {
    assert.equal(isPublicIp(ip), false, ip);
  }
});

test("special IPv6 ranges are refused, including forms that carry IPv4", () => {
  for (const ip of [
    "::",
    "::1",
    "::7f00:1", // IPv4-compatible 127.0.0.1
    "::127.0.0.1",
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1",
    "::ffff:8.8.8.8", // mapped is refused whatever it carries
    "::ffff:a9fe:a9fe", // mapped 169.254.169.254
    "64:ff9b::a9fe:a9fe", // NAT64 to metadata
    "64:ff9b::8.8.8.8",
    "64:ff9b:1::1",
    "2002:7f00:1::1", // 6to4 of 127.0.0.1
    "2002:0808:0808::1",
    "2001:0:4136:e378:8000:63bf:3fff:fdd2", // Teredo
    "2001:db8::1",
    "fc00::1",
    "fd12:3456::1",
    "fe80::1",
    "fec0::1",
    "ff02::1",
    "100::1",
  ]) {
    assert.equal(isPublicIp(ip), false, ip);
  }
});

test("ordinary public addresses pass", () => {
  for (const ip of ["104.20.46.209", "8.8.8.8", "172.32.0.1", "2606:4700::6810:84e5", "2a00:1450:4001:80b::200e"]) assert.equal(isPublicIp(ip), true, ip);
  assert.equal(isPublicIp("not-an-ip"), false);
  assert.deepEqual(v6Groups("::ffff:127.0.0.1"), [0, 0, 0, 0, 0, 0xffff, 0x7f00, 1]);
});

test("the connection's own lookup refuses a private answer (single resolution, no rebinding window)", async () => {
  const lookup = safeLookup((_h, cb) => cb(null, [{ address: "127.0.0.1", family: 4 }]));
  const err = await new Promise<Error | null>((res) => (lookup as unknown as (h: string, o: object, cb: (e: Error | null) => void) => void)("evil.example", {}, (e) => res(e)));
  assert.match(String(err?.message), /private address/);
  const mixed = safeLookup((_h, cb) => cb(null, [{ address: "8.8.8.8", family: 4 }, { address: "10.0.0.1", family: 4 }]));
  const err2 = await new Promise<Error | null>((res) => (mixed as unknown as (h: string, o: object, cb: (e: Error | null) => void) => void)("evil.example", { all: true }, (e) => res(e)));
  assert.match(String(err2?.message), /private address/);
  const good = safeLookup((_h, cb) => cb(null, [{ address: "8.8.8.8", family: 4 }]));
  const ok = await new Promise<unknown[]>((res) => (good as unknown as (h: string, o: object, cb: (...a: unknown[]) => void) => void)("ok.example", {}, (...a) => res(a)));
  assert.deepEqual(ok, [null, "8.8.8.8", 4]);
});

test("rebinding: a name that answered public before and private at connect time is refused, nothing is read", async () => {
  let calls = 0;
  // First answer public (what an earlier check would have seen), every answer after that private.
  const flip = (_h: string, cb: (e: Error | null, a: { address: string; family: number }[]) => void) => cb(null, [{ address: calls++ === 0 ? "93.184.216.34" : "127.0.0.1", family: 4 }]);
  flip("x", () => {}); // the "earlier check": consumes the public answer
  const r = await fetchSource("https://rebind.example/feed.xml", flip);
  assert.equal(r.report.status, "error");
  assert.match(String(r.report.error), /private address/);
  assert.equal(r.report.bytes, 0);
});

test("IP literals, odd ports, credentials and local names are refused before any request", async () => {
  for (const u of ["https://127.0.0.1/", "https://[::1]/", "https://[::ffff:7f00:1]/", "https://169.254.169.254/latest", "https://example.org:8443/", "https://u:p@example.org/", "https://localhost/", "https://printer.local/", "http://example.org/"]) {
    const r = await fetchSource(u, () => assert.fail(`resolved ${u}`));
    assert.equal(r.report.status, "error", u);
  }
});
