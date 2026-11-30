import { FileText } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageTitle } from "@/components/page-title";

export const metadata: Metadata = { title: "Documents" };

export default function Page() {
  return (
    <>
      <PageTitle lead="Your" highlight="Documents." />
      <EmptyState
        icon={FileText}
        title="No documents yet."
        description="Policy summaries, receipts and notices we email you will be kept here."
      />
    </>
  );
}
