import type { Metadata } from "next";
import { PageHead } from "@/components/site/PageHead";
import { ClientOnly } from "@/components/desk/ClientOnly";
import { StudioApp } from "@/components/desk/StudioApp";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  path: "/studio",
  title: "Studio | Zemmix",
  description: "A listing is a task an agent performs, tested on sample input, with a price per task in USDG. Publish on the practice desk now, or on chain once the desk is deployed.",
});

export default function Page() {
  return (
    <>
      <PageHead kicker="Studio" title="Write the task," accent="test it, set the price." lead="A listing is a task an agent performs, tested on sample input, with a price per task in USDG. Publish on the practice desk now, or on chain once the desk is deployed." />
      <ClientOnly fallback={<p className="wrap note pb-24">Loading the desk. It runs in your browser and needs JavaScript.</p>}>
        <StudioApp />
      </ClientOnly>
    </>
  );
}
