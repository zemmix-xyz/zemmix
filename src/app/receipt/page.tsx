import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHead } from "@/components/site/PageHead";
import { ClientOnly } from "@/components/desk/ClientOnly";
import { ReceiptApp } from "@/components/desk/ReceiptApp";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  path: "/receipt",
  title: "Receipts | Zemmix",
  description: "The contract stores a receipt id for each finished request. Read one here: the facts, the events with their transactions, the id recomputed, and the result checked against its hash.",
});

export default function Page() {
  return (
    <>
      <PageHead kicker="Receipts" title="A receipt" accent="for every payment." lead="The contract stores a receipt id for each finished request. Read one here: the facts, the events with their transactions, the id recomputed, and the result checked against its hash." />
      <ClientOnly fallback={<p className="wrap note pb-24">Loading the desk. It runs in your browser and needs JavaScript.</p>}>
        <Suspense fallback={null}>
          <ReceiptApp />
        </Suspense>
      </ClientOnly>
    </>
  );
}
