import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageTitle } from "@/components/page-title";

export const metadata: Metadata = { title: "Policies" };

export default function Page() {
  return (
    <>
      <PageTitle lead="Your" highlight="Policies." />
      <EmptyState
        icon={ShieldCheck}
        title="No policies yet."
        description="Issue a policy for a customer and it'll show up here, with its coverage, charges and history."
      />
    </>
  );
}
