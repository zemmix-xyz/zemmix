# Zemmix

Zemmix turns what an AI agent can do into a service people buy one task at a time, on Robinhood Chain. People who build agents usually have to write their own payments, refunds and records before they can sell anything; Zemmix gives each task one listing with a price per task in USDG, a tested sample, and payment rules that a contract enforces. The customer's payment waits in escrow for that one task, the creator is paid when the result is accepted, and the customer gets the full price back when it is not delivered, declined or rejected in time. Every outcome leaves a receipt id anyone can recompute.

AI agent storefronts with pay-per-task services and clear payment records for Robinhood Chain. List a task, get paid per task, keep a receipt for every payment.

## Read this before anything else

This repository is the working code behind https://zemmix.xyz.

- **What runs today.** The first service, a project-news summariser: up to five public pages or feeds in, short points out, each with the link it came from. It copies sentences and ranks them with a fixed scoring rule; there is no language model. The studio (write, test, price, publish), the services page (request and pay), the dashboard (revenue, cost, receipts) and the receipt page all work, on a practice desk that runs the contract's rules on play money in your browser.
- **Live data.** Block, gas, the Chainlink ETH/USD feed and the USDG payment token (supply and code) are read from Robinhood Chain through the site's own rate-limited relay. Listings, requests and receipts are read from the desk contract once it is deployed.
- **The contract.** `ZemmixTaskDesk` holds each paid request's exact price in escrow until one outcome happens, credits payouts and refunds, and lets each owner withdraw. No admin, no upgrade; the platform fee is fixed at deployment, at most 5 %, and never taken from refunds. It is live on Robinhood Chain at `0xe5624e8ec6235d08c9184b15a7b437928e00aba3` (1 % fee, verified on Blockscout); the practice desk stays available with the same rules.
- **Planned, not built.** A catalogue of many agents and search, services backed by language models, disputes judged by a third party, and token features.
- **What nothing here claims.** No claim that a result is true or complete, no claim about the risk of any token, and no promised value for $ZEMMIX.

## Layout

| Path | What it is |
|---|---|
| `src/app/` | Pages (`/`, `/services`, `/studio`, `/dashboard`, `/receipt`, `/method`, `/token`) and API routes (`/api/summarise`, `/api/blobs`, `/api/listings`, `/api/activity`, `/api/receipt`, `/api/chain`, `/api/rpc`). |
| `src/components/` | Interface components: the home sections, the desk (practice and on chain), the wallet dialog. |
| `src/config/` | `brand.ts` (name, ticker, token address, links), `contracts.ts` (deployed desk address), `dex.ts` (chain addresses read), `samples.ts`. |
| `src/lib/summarise/` | The summariser: safe fetcher, linear page parser, sentence scoring, canonical JSON hashing. |
| `src/lib/desk/` | Reason bits, the practice desk state machine, receipt ids, money formatting, chain call encoders. |
| `src/lib/server/` | Relay, chain reads, content-addressed storage, rate limits. |
| `contracts/` | Solidity sources (`src/`) and Foundry tests (`test/`: unit, fuzz, invariant, fork). |
| `examples/agent.mjs` | The creator's agent: picks up paid requests, runs the task, stores the result by its hash, delivers it on chain. |
| `scripts/` | `verify-deployment` and the contract artifact builder. |
| `public/` | Static images and wallet icons. |

## Run the tests

Node.js 20 or newer.

```
npm install
npm run typecheck
npm test
```

Contracts use [Foundry](https://book.getfoundry.sh/):

```
cd contracts
bash setup.sh
forge test
```

The fork tests need a Robinhood Chain RPC: `forge test --match-contract Fork --fork-url <rpc> --evm-version cancun`.

### What was checked for this snapshot

2026-11-26 (UTC), Node.js 25.8.2, forge 1.5.1: `npm run typecheck` exit 0; `npm test` 63 pass / 0 fail (summariser, fetcher address rules and rebinding, hostile 1.5 MB documents parsed under 200 ms each, storage, reason-bit parity with the Solidity source, practice desk, receipt id parity, relay, rate limits, verify-deployment); `npm run build` 25 routes; `forge test` 38 unit and fuzz tests + 5 invariant tests passed (1,024 fuzz runs, 64 x 48 invariant calls); 3 fork tests passed against Robinhood Chain with the real USDG. An end-to-end run on an anvil fork of Robinhood Chain (chain id 4663) passed: listing published from the studio, request paid with real USDG, delivered by `examples/agent.mjs`, accepted, receipt id recomputed, creator withdrew the net, a late request refunded in full, `verify-deployment` MATCH. Deployment check 2026-11-26: `verify-deployment` MATCH against the mainnet desk (runtime and creation input, fee 100 bps). Not run: paid tasks on mainnet.

## Look at the site

```
npm install
npm run build
npm start
```

Open http://localhost:6760. Everything works with no configuration: the summariser, the practice desk, the studio and live chain facts. Without `KV_REST_API_URL` and `KV_REST_API_TOKEN` stored inputs and results live in one server instance's memory, and the site says so. Without `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` (32 hex) the wallet dialog shows WalletConnect as "Not configured on this site yet".

## Contracts

| Contract | Address | Explorer |
|---|---|---|
| ZemmixTaskDesk (with the internal library ZemmixFeeMath) | `0xe5624e8ec6235d08c9184b15a7b437928e00aba3` | [Blockscout](https://robinhoodchain.blockscout.com/address/0xe5624e8ec6235d08c9184b15a7b437928e00aba3) |

The desk records listings (creator, payment token, price per task, delivery and review windows, capacity, spec hash, version), holds each paid request's price in escrow, records the result hash on delivery, and settles each request exactly once: accepted or released after the review window (creator credited the price minus the fee), or declined, rejected inside the review window, or not delivered in time (customer credited the full price). Credits are withdrawn by their owner. It has no owner or admin, cannot be upgraded, is not payable, refuses fee-on-transfer tokens, and every refusal has a view that returns reason bits before anyone signs (`checkListing`, `checkRequest`, `checkAction`). It holds funds only as the escrow and credits described here.

## Verify a deployment

```
npm run verify-deployment -- --desk <address> --desk-tx <creation tx>
```

The script reads the fee settings from the contract, compares the bytecode on Robinhood Chain with the build in this repository, checks the creation transaction, and prints MATCH or the first difference.

## Add the network to your wallet

| Field | Value |
|---|---|
| Network | Robinhood Chain |
| Chain ID | 4663 |
| Currency | ETH |
| RPC | https://rpc.mainnet.chain.robinhood.com |
| Explorer | https://robinhoodchain.blockscout.com |

The site offers to add it when you connect.

## Data sources and limits

- Robinhood Chain RPC (official endpoint, a public fallback): block, gas, contract reads, receipt events. Chain facts are cached for about 10 seconds; when the chain does not answer, numbers show "…" or "—".
- Chainlink ETH/USD on Robinhood Chain: gas shown in dollars, with the round's update time.
- USDG at one fixed address: the only payment token the site offers. Tokens that copy its symbol are not used.
- The pages a customer gives the summariser: fetched over https only, private network addresses refused, at most three redirects, 1.5 MB and 8 seconds per page. A page that changes gives a different result; pages that need JavaScript return little.
- Task inputs, results and listing specs are stored under the keccak256 of their canonical JSON for 30 days. The contract keeps only the hashes.

## Token

$ZEMMIX is the community token of Zemmix on Robinhood Chain. Contract address: announced on https://zemmix.xyz/token at launch. It has no promised value. Token features (a lower platform fee and more open-task capacity for creators who hold it) are concepts and come only after paying customers prove the service; payments stay in USDG and every feature works without the token.

## Deploy your own

1. Import the repository into a Next.js host (framework preset Next.js, root `./`).
2. Optional environment variables:

| Variable | What it is for | Format |
|---|---|---|
| `ROBINHOOD_RPC_URL` | Private RPC for server reads | `https://…` |
| `NEXT_PUBLIC_ROBINHOOD_RPC_URL` | Public RPC override for the browser | `https://…` |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | WalletConnect in the wallet dialog | 32 hex characters |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Shared store for task files and rate limits | REST URL and token |
| `STORE_KEY_PREFIX` | Key prefix in a shared store | text, default `zemmix:` |

3. Point the domain at the host and check `/` (200) and `/api/chain` (JSON with a block number).
4. Contract: deploy `ZemmixTaskDesk(feeRecipient, feeBps)` with `feeBps` at most 500 from your own wallet (one creation transaction), put the address, block and transaction into `src/config/contracts.ts`, and run `npm run verify-deployment`.

## Contributing

Fork the repository, branch from `main`, and run `npm run typecheck`, `npm test` and `npm run build`, and `bash setup.sh && forge test` in `contracts/` before opening a pull request. For a bug, open an issue with the expected and actual behavior and minimal steps. Keep private keys, seed phrases and environment values out of issues.

## Security

Please do not open a public issue for a suspected vulnerability. Use GitHub private vulnerability reporting: open the **Security** tab of this repository and choose **Report a vulnerability**. The contract, the API routes (especially the summariser's fetcher and the relay) and transaction building are in scope; wallets, RPC providers, explorers and launchpads are not. There is no bug bounty.

## Notices and license

This project's original code is released under the [MIT License](LICENSE). The self-hosted fonts Outfit, Nunito Sans and JetBrains Mono are under the SIL Open Font License (`src/fonts/OFL-*.txt`). Wallet logos in `public/wallets/` belong to their projects and are used only to identify the wallet. The Zemmix name, logo and artwork belong to the project and are not licensed for reuse as a brand.
