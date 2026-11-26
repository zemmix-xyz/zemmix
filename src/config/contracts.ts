import { isAddress } from "@/config/brand";

/*
 * Zemmix's own contract on Robinhood Chain (chain 4663). Deployed 26 Nov 2026 by the owner;
 * address, block and creation tx below. Check it yourself: `npm run verify-deployment -- --desk <address>
 * --desk-tx <tx>` prints MATCH.
 *   desk  ZemmixTaskDesk (+ internal library ZemmixFeeMath, inlined): service listings (creator, price per task, token, windows),
 *         one escrow per paid request, delivery of a result hash, accept / reject inside the review window, refunds when a task
 *         is declined or not delivered in time, release after the review window, pull withdrawals, a receipt id per outcome.
 *         Fee fixed at deployment (<= 5 %), no admin, no upgrade.
 */
const DEPLOYED = {
  desk: "0xe5624e8ec6235d08c9184b15a7b437928e00aba3",
  /** Block of the deployment transaction (log scans start here). */
  block: 123516306,
  /** Creation transaction. */
  tx: "0x8ea846b9a89394ff19ef513f5af06da1ffdb10fbd822ec93403d7114deb46fd8",
};

/**
 * Local tests only: NEXT_PUBLIC_ZEMMIX_TEST_CONTRACTS='{"desk":"0x…","block":1}' at build time points a second build at a
 * contract on an anvil chain. Never set it on Vercel.
 */
function testOverride(): typeof DEPLOYED | null {
  const raw = process.env.NEXT_PUBLIC_ZEMMIX_TEST_CONTRACTS;
  if (!raw) return null;
  try {
    const v = { ...DEPLOYED, ...(JSON.parse(raw) as Partial<typeof DEPLOYED>) };
    return isAddress(v.desk) ? v : null;
  } catch {
    return null;
  }
}

export const CONTRACTS = testOverride() ?? DEPLOYED;
export const deskLive = () => isAddress(CONTRACTS.desk);
export const CONTRACT_NAME = "ZemmixTaskDesk" as const;
