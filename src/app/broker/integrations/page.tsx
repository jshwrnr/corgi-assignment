import { Plug } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageTitle } from "@/components/page-title";

export const metadata: Metadata = { title: "Integrations" };

export default function Page() {
  return (
    <>
      <PageTitle lead="Integration" highlight="Events." />
      <EmptyState
        icon={Plug}
        title="No events yet."
        description="Every Stripe payment event and every email sent through Resend will be logged here."
        footnote="This log is the evidence of the live sandbox integrations."
      />
    </>
  );
}
