import { BRAND, CHAIN } from "@/config/brand";
import { CONTRACTS, deskLive } from "@/config/contracts";
import { USDG } from "@/config/dex";

export const dynamic = "force-static";

export function GET() {
  const lines = [
    `# ${BRAND.name}`,
    "",
    `> ${BRAND.slogan} ${BRAND.tagline} A creator lists one task (price per task in USDG, delivery window, review window, capacity, spec hash); a customer pays into an escrow for that one request; the creator delivers a result hash; the customer accepts (payment released minus a fee fixed at deployment, at most 5 %) or rejects inside the review window (refund), and a request not delivered in time is refunded. Every outcome stores a receipt id. First service: a project-news summariser (extractive, no language model) that returns points with their source links. Prototype; no token needed. Not affiliated with Robinhood.`,
    "",
    `Network: ${CHAIN.name} (chain ${CHAIN.id}), payment token USDG ${USDG.address}`,
    `Services: ${BRAND.url}/services`,
    `Studio: ${BRAND.url}/studio`,
    `Receipts: ${BRAND.url}/receipt`,
    `How it works: ${BRAND.url}/method`,
    `Summariser API: POST ${BRAND.url}/api/summarise {"input":{"sources":["https://…"],"points":5,"focus":[]}}`,
    `Stored files: GET ${BRAND.url}/api/blobs/<keccak256 of canonical JSON>`,
    `Listings (JSON): ${BRAND.url}/api/listings`,
    `Receipt (JSON): ${BRAND.url}/api/receipt?id=<request number>`,
    `ZemmixTaskDesk: ${deskLive() ? CONTRACTS.desk : "not deployed yet"}`,
  ];
  return new Response(lines.join("\n") + "\n", { headers: { "content-type": "text/plain; charset=utf-8" } });
}
