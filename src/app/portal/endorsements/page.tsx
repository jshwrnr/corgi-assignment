import { Signature } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageTitle } from "@/components/page-title";

export const metadata: Metadata = { title: "Endorsements" };

export default function Page() {
  return (
    <>
      <PageTitle lead="Your" highlight="Coverage changes." />
      <EmptyState
        icon={Signature}
        title="No changes yet."
        description="An endorsement changes your policy partway through its term, like adding cyber coverage. Changes your broker makes show up here."
      />
    </>
  );
}
