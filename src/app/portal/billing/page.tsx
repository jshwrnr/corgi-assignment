import { Receipt } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageTitle } from "@/components/page-title";

export const metadata: Metadata = { title: "Billing" };

export default function Page() {
  return (
    <>
      <PageTitle lead="Payments &" highlight="Statement." />
      <EmptyState
        icon={Receipt}
        title="Nothing billed yet."
        description="Every charge, payment and refund will appear here, each with the calculation behind it."
        footnote="Nothing is charged until your broker issues a policy."
      />
    </>
  );
}
