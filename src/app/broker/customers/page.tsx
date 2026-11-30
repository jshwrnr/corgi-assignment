import { Users } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageTitle } from "@/components/page-title";

export const metadata: Metadata = { title: "Customers" };

export default function Page() {
  return (
    <>
      <PageTitle lead="Your" highlight="Customers." />
      <EmptyState
        icon={Users}
        title="No customers yet."
        description="Add a business you insure and we'll create their login so they can see their coverage and pay."
      />
    </>
  );
}
