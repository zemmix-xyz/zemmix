"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { NAV } from "@/config/nav";
import { CHAIN } from "@/config/brand";
import { Wordmark } from "@/components/site/Mark";
import { ArrowRight, CloseIcon, MenuIcon } from "@/components/site/Icons";
import { NavWallet } from "@/components/wallet/WalletButton";
import { CaBox } from "@/components/site/CaCopy";
import { useFocusTrap } from "@/components/site/useFocusTrap";
import { gwei, useChain } from "@/components/site/useChain";

/*
 * The reference's top: a coloured strip with a live counter and a gold pill (here: the chain's live block and gas, read now), a
 * thin utility line, then the header with the wordmark, a pill navigation in the middle and a gradient call to action. A
 * magenta line under the header grows with the scroll position.
 */
export function SiteHeader() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const { data } = useChain();
  return (
    <>
      <div className="strip" data-testid="net-strip">
        <span className="pulse-dot" aria-hidden="true" />
        <span className="long">{CHAIN.name} is live:</span>
        <span className="clock" title="Latest block, read through the site relay">
          block {data?.block ? data.block.toLocaleString("en-US") : "…"}
        </span>
        <span className="clock" title="Gas price now">
          {gwei(data?.gasPriceWei)} gwei
        </span>
        <Link className="go" href="/services">
          Try a task <ArrowRight size={12} />
        </Link>
      </div>
      <div className="wrap util">
        <span className="truncate">
          <span className="dot" aria-hidden="true" />
          Pay per task in USDG. Escrow per request, refund when a task is not delivered.
        </span>
        <span className="right mono shrink-0">chain {CHAIN.id} · gas ETH · Prototype</span>
      </div>
      <header className="hd">
        <div className="wrap hd-bar">
          <Link href="/" aria-label="Zemmix home" className="shrink-0">
            <Wordmark size={20} />
          </Link>
          <nav aria-label="Main" className="hd-nav">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} aria-current={path === n.href || path.startsWith(`${n.href}/`) ? "page" : undefined}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex min-w-0 items-center gap-2 min-[1181px]:ml-0">
            <NavWallet label="Connect" />
            <button type="button" className="rq-iconbtn min-[1181px]:hidden" aria-label="Open the menu" aria-expanded={open} onClick={() => setOpen(true)} data-testid="menu-open">
              <MenuIcon size={18} />
            </button>
          </div>
        </div>
        <span className="hd-progress" aria-hidden="true" />
      </header>
      {open ? <MobileMenu onClose={() => setOpen(false)} path={path} /> : null}
    </>
  );
}

function MobileMenu({ onClose, path }: { onClose: () => void; path: string }) {
  const trap = useRef<HTMLDivElement>(null);
  useFocusTrap(trap, true, onClose);
  return createPortal(
    <div className="hd-menu" role="dialog" aria-modal="true" aria-label="Menu" ref={trap} data-testid="menu">
      <div className="wrap flex h-[76px] items-center justify-between">
        <Wordmark size={19} />
        <button type="button" className="rq-iconbtn" aria-label="Close the menu" onClick={onClose}>
          <CloseIcon size={16} />
        </button>
      </div>
      <nav className="wrap mt-2" aria-label="Main">
        {[{ href: "/", label: "Home" }, ...NAV].map((n) => (
          <Link key={n.href} href={n.href} onClick={onClose} className="big" aria-current={path === n.href ? "page" : undefined}>
            {n.label}
            <ArrowRight size={18} />
          </Link>
        ))}
      </nav>
      <div className="wrap mt-8 grid gap-3 pb-10">
        <Link href="/services" className="btn btn-mag w-full" onClick={onClose}>
          Open the services
        </Link>
        <CaBox testid="menu-ca" />
      </div>
    </div>,
    document.body,
  );
}
