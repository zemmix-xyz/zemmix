import type { Metadata } from "next";
import { PageHead } from "@/components/site/PageHead";
import { ClientOnly } from "@/components/desk/ClientOnly";
import { DashboardApp } from "@/components/desk/DashboardApp";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  path: "/dashboard",
  title: "Dashboard | Zemmix",
  description: "For creators: revenue net of the fee, your stated operating cost, gas, and the margin. For customers: what you paid, what is in escrow, what came back.",
});

export default function Page() {
  return (
    <>
      <PageHead kicker="Dashboard" title="Revenue," accent="cost and receipts in one place." lead="For creators: revenue net of the fee, your stated operating cost, gas, and the margin. For customers: what you paid, what is in escrow, what came back." />
      <ClientOnly fallback={<p className="wrap note pb-24">Loading the desk. It runs in your browser and needs JavaScript.</p>}>
        <DashboardApp />
      </ClientOnly>
    </>
  );
}
