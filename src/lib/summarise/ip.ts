import { isIP } from "node:net";

/*
 * Which addresses the summariser may connect to. Everything that is not plainly a public unicast address is refused, including
 * the IPv6 forms that carry an IPv4 address inside (mapped, compatible, NAT64, 6to4, Teredo), so no private or metadata
 * address can be reached through a translation range.
 */

function v4Public(ip: string): boolean {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((x) => !Number.isInteger(x) || x < 0 || x > 255)) return false;
  const [a, b, c] = p;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false; // this-network, private, loopback, multicast/reserved
  if (a === 169 && b === 254) return false; // link-local, incl. 169.254.169.254 metadata
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT 100.64/10
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false; // 192.0.0/24 IETF, 192.0.2/24 docs
  if (a === 198 && (b === 18 || b === 19)) return false; // 198.18/15 benchmarking
  if (a === 198 && b === 51 && c === 100) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  if (a === 192 && b === 88 && c === 99) return false; // 6to4 relay anycast
  return true;
}

/** Eight 16-bit groups of an IPv6 address (with an embedded dotted IPv4 tail handled), or null. */
export function v6Groups(ip: string): number[] | null {
  let s = ip.toLowerCase().split("%")[0];
  const dotted = s.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) {
    const p = dotted[1].split(".").map(Number);
    if (p.some((x) => x > 255)) return null;
    s = `${s.slice(0, -dotted[1].length)}${((p[0] << 8) | p[1]).toString(16)}:${((p[2] << 8) | p[3]).toString(16)}`;
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const all = [...head, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...tail];
  const out = all.map((h) => (/^[0-9a-f]{1,4}$/.test(h) ? parseInt(h, 16) : NaN));
  return out.length === 8 && out.every((x) => Number.isFinite(x)) ? out : null;
}

function v6Public(ip: string): boolean {
  const g = v6Groups(ip);
  if (!g) return false;
  const [g0, g1] = g;
  if (g.slice(0, 6).every((x) => x === 0)) return false; // ::, ::1 and IPv4-compatible ::/96
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return false; // IPv4-mapped ::ffff:0:0/96
  if (g0 === 0 && g1 === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0xffff && g[5] === 0) return false; // ::ffff:0:0:0/96 translated
  if (g0 === 0x64 && g1 === 0xff9b) return false; // NAT64 64:ff9b::/96 and 64:ff9b:1::/48
  if (g0 === 0x2002) return false; // 6to4
  if (g0 === 0x2001 && g1 === 0) return false; // Teredo 2001::/32
  if (g0 === 0x2001 && g1 === 0xdb8) return false; // documentation
  if (g0 === 0x2001 && g1 < 0x200) return false; // other IETF special 2001:0000::/23
  if ((g0 & 0xfe00) === 0xfc00) return false; // ULA fc00::/7
  if ((g0 & 0xffc0) === 0xfe80 || (g0 & 0xffc0) === 0xfec0) return false; // link-local, site-local
  if ((g0 & 0xff00) === 0xff00) return false; // multicast
  if (g0 === 0x100 && g1 === 0 && g[2] === 0 && g[3] === 0) return false; // discard 100::/64
  return (g0 & 0xe000) === 0x2000; // global unicast 2000::/3 only
}

export function isPublicIp(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) return v4Public(ip);
  if (v === 6) return v6Public(ip);
  return false;
}
