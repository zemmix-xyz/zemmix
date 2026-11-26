"use client";

import { CHAIN } from "@/config/brand";
import { USDG } from "@/config/dex";
import { gwei, useChain } from "@/components/site/useChain";

/* Two marquee strips like the reference (46 s and 56 s loops, paused on hover): live chain facts, then what a listing carries. */
export function Marquees() {
  const { data } = useChain();
  const supply = data?.usdg?.supply ? Math.round(Number(BigInt(data.usdg.supply) / 10n ** BigInt(USDG.decimals))).toLocaleString("en-US") : "…";
  const live = [
    ["Chain", `${CHAIN.name} · ${CHAIN.id}`],
    ["Block", data?.block ? data.block.toLocaleString("en-US") : "…"],
    ["Gas", `${gwei(data?.gasPriceWei)} gwei`],
    ["ETH / USD", data?.ethUsd ? `$${data.ethUsd.price.toFixed(2)} (Chainlink)` : "…"],
    ["USDG supply", `${supply}`],
    ["Task desk", data?.deskCode === null || data?.deskCode === undefined ? "not deployed yet" : data.deskCode ? "live" : "no code"],
  ];
  const carries = ["Price per task", "Payment token", "Delivery window", "Review window", "Open-task capacity", "Task spec hash", "Sample result hash", "Fee in basis points", "Receipt id"];
  return (
    <div data-testid="marquees">
      <div className="mq">
        <span className="mq-label">
          <span className="pulse-dot" aria-hidden="true" /> Live now
        </span>
        <div className="min-w-0 overflow-hidden">
          <div className="mq-track" style={{ "--mq-dur": "46s" } as React.CSSProperties}>
            {[...live, ...live].map(([k, v], i) => (
              <span key={i} className="mq-item" aria-hidden={i >= live.length ? true : undefined}>
                <span className="dia">◆</span>
                {k} <b>{v}</b>
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="mq">
        <span className="mq-label">
          <span className="pulse-dot" aria-hidden="true" /> A listing carries
        </span>
        <div className="min-w-0 overflow-hidden">
          <div className="mq-track" style={{ "--mq-dur": "56s" } as React.CSSProperties}>
            {[...carries, ...carries].map((k, i) => (
              <span key={i} className="mq-item" aria-hidden={i >= carries.length ? true : undefined}>
                <span className="dia">◆</span>
                <b>{k}</b>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
