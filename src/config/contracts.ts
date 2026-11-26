import { isAddress } from "@/config/brand";

/*
 * Zemmix's own contract on Robinhood Chain (chain 4663). Not deployed yet: the owner deploys it from /deploy (localhost only),
 * then pastes the address, block and creation tx here. Check it yourself: `npm run verify-deployment -- --desk <address>
 * --desk-tx <tx>` prints MATCH.
 *   desk  ZemmixTaskDesk (+ internal library ZemmixFeeMath, inlined): service listings (creator, price per task, token, windows),
 *         one escrow per paid request, delivery of a result hash, accept / reject inside the review window, refunds when a task
 *         is declined or not delivered in time, release after the review window, pull withdrawals, a receipt id per outcome.
 *         Fee fixed at deployment (<= 5 %), no admin, no upgrade.
 */
const DEPLOYED = {
  desk: "",
  /** Block of the deployment transaction (log scans start here). */
  block: 0,
  /** Creation transaction. */
  tx: "",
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
