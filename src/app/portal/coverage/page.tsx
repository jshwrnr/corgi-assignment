import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageTitle } from "@/components/page-title";

export const metadata: Metadata = { title: "Coverage" };

export default function Page() {
  return (
    <>
      <PageTitle lead="Your" highlight="Coverage." />
      <EmptyState
        icon={ShieldCheck}
        title="Let's get you covered."
        description="Once your broker issues a policy it appears here, with your coverage, limits and dates."
      />
    </>
  );
}
