import { BRAND } from "@/config/brand";

export const NAV = [
  { href: "/services", label: "Services" },
  { href: "/studio", label: "Studio" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/receipt", label: "Receipts" },
  { href: "/method", label: "How it works" },
  { href: "/token", label: BRAND.symbol },
] as const;

/** Every public route, for the sitemap. */
export const ROUTES = ["/", "/services", "/studio", "/dashboard", "/receipt", "/method", "/token"] as const;
