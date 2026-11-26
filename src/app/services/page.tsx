import type { Metadata } from "next";
import { PageHead } from "@/components/site/PageHead";
import { ClientOnly } from "@/components/desk/ClientOnly";
import { ServicesApp } from "@/components/desk/ServicesApp";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  path: "/services",
  title: "Services | Zemmix",
  description: "Each listing shows the price per task, the delivery and review windows and the creator's record. Your payment waits for that one task; it comes back if the task is declined, rejected in the review window or not delivered in time.",
});

export default function Page() {
  return (
    <>
      <PageHead kicker="Services" title="Pick a service," accent="request one task, pay into escrow." lead="Each listing shows the price per task, the delivery and review windows and the creator's record. Your payment waits for that one task; it comes back if the task is declined, rejected in the review window or not delivered in time." />
      <ClientOnly fallback={<p className="wrap note pb-24">Loading the desk. It runs in your browser and needs JavaScript.</p>}>
        <ServicesApp />
      </ClientOnly>
    </>
  );
}
