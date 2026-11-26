// The creator's agent for a Zemmix listing: finds paid requests on the creator's listings, fetches each task input by its hash
// from the site, runs the summariser, stores the result by its hash, and delivers that hash on chain. It only ever signs with
// the creator's own key; it never touches the customer's funds (the contract decides payouts and refunds).
//
//   AGENT_KEY=0x… DESK=0x… [RPC=https://rpc.mainnet.chain.robinhood.com] [SITE=https://zemmix.xyz] node examples/agent.mjs status
//   … node examples/agent.mjs once     deliver every paid request that is still inside its delivery window, then exit
//   … node examples/agent.mjs watch    the same every 15 s until stopped
import { readFileSync } from "node:fs";
import { createPublicClient, createWalletClient, defineChain, http, keccak256, toBytes } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const ART = JSON.parse(readFileSync(new URL("../src/lib/contracts/artifacts.json", import.meta.url), "utf8")).contracts.ZemmixTaskDesk;
const RPC = process.env.RPC || "https://rpc.mainnet.chain.robinhood.com";
const SITE = (process.env.SITE || "https://zemmix.xyz").replace(/\/$/, "");
const DESK = process.env.DESK;
const KEY = process.env.AGENT_KEY || process.env.AGENT_PK;
if (!DESK || !KEY) {
  console.error("set DESK=<ZemmixTaskDesk address> and AGENT_KEY=<the creator's private key>");
  process.exit(2);
}
const chain = defineChain({ id: 4663, name: "Robinhood Chain", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: [RPC] } } });
const account = privateKeyToAccount(KEY);
const pub = createPublicClient({ chain, transport: http(RPC) });
const wallet = createWalletClient({ chain, transport: http(RPC), account });
const read = (functionName, args = []) => pub.readContract({ address: DESK, abi: ART.abi, functionName, args });

/** Canonical JSON (sorted keys, no spaces): the same bytes the site hashes. */
function canonical(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`;
}
const hashOf = (v) => keccak256(toBytes(canonical(v)));

async function openRequests() {
  const lids = await read("listingsOf", [account.address]);
  const out = [];
  for (const lid of lids) {
    const n = await read("requestsOfListingCount", [lid]);
    const ids = await read("requestsOfListing", [lid, n > 200n ? n - 200n : 0n, 200n]);
    for (const id of ids) {
      const r = await read("getRequest", [id]);
      out.push({ id, listingId: lid, ...r });
    }
  }
  return out;
}

async function deliverOne(r) {
  const res = await fetch(`${SITE}/api/blobs/${r.inputHash}`);
  if (!res.ok) return `request ${r.id}: input ${r.inputHash} is not stored on the site (${res.status}); decline it so the customer is refunded`;
  const input = await res.json();
  if (hashOf(input).toLowerCase() !== r.inputHash.toLowerCase()) return `request ${r.id}: stored input does not match its hash; skipped`;
  const run = await fetch(`${SITE}/api/summarise`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ input }) }).then((x) => x.json());
  if (run.error) return `request ${r.id}: summariser refused: ${run.error}`;
  if (hashOf(run.result).toLowerCase() !== run.resultHash.toLowerCase()) return `request ${r.id}: result hash mismatch; skipped`;
  const put = await fetch(`${SITE}/api/blobs`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ data: run.result }) }).then((x) => x.json());
  if (put.hash?.toLowerCase() !== run.resultHash.toLowerCase()) return `request ${r.id}: the site stored a different hash; skipped`;
  const bits = await read("checkAction", [r.id, account.address, 1, run.resultHash]);
  if (bits !== 0n) return `request ${r.id}: desk refuses delivery now (bits ${bits})`;
  const tx = await wallet.writeContract({ address: DESK, abi: ART.abi, functionName: "deliver", args: [r.id, run.resultHash] });
  const rc = await pub.waitForTransactionReceipt({ hash: tx });
  return `request ${r.id}: delivered ${run.result.points.length} points, result ${run.resultHash}, tx ${tx} (${rc.status}, ${rc.gasUsed} gas)`;
}

async function once() {
  const now = BigInt(Math.floor(Date.now() / 1000));
  const block = await pub.getBlock();
  const t = block.timestamp > now ? block.timestamp : now;
  const reqs = (await openRequests()).filter((r) => r.status === 1 && r.deliverBy >= block.timestamp && t > 0n);
  if (reqs.length === 0) console.log("no paid requests waiting for delivery");
  for (const r of reqs) console.log(await deliverOne(r));
}

const cmd = process.argv[2] ?? "status";
if (cmd === "status") {
  const reqs = await openRequests();
  console.log(`creator ${account.address}: ${reqs.length} requests`);
  for (const r of reqs) console.log(`  #${r.id} listing ${r.listingId} status ${r.status} amount ${r.amount}`);
} else if (cmd === "once") {
  await once();
} else if (cmd === "watch") {
  for (;;) {
    await once().catch((e) => console.log("round failed:", e.shortMessage ?? e.message));
    await new Promise((r) => setTimeout(r, 15_000));
  }
} else {
  console.error("commands: status | once | watch");
  process.exit(2);
}
