import { CalendarClock } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageTitle } from "@/components/page-title";

export const metadata: Metadata = { title: "Settings" };

export default function Page() {
  return (
    <>
      <PageTitle lead="Demo" highlight="Settings." />
      <EmptyState
        icon={CalendarClock}
        title="Demo clock coming soon."
        description="You'll be able to move the app's date forward here, to show what happens weeks later without waiting."
      />
    </>
  );
}
