import type { Metadata } from "next";
import { PageTitle } from "@/components/page-title";
import { TitledSection } from "@/components/titled-section";
import { formatDate } from "@/domain/dates";
import { requireUser } from "@/server/auth/current-user";
import { getAsOfDate } from "@/server/settings";
import { DemoClockForm } from "@/components/demo-clock-form";
import { ResetDemo } from "./reset-demo";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireUser("broker");
  const asOf = await getAsOfDate();
  return (
    <>
      <PageTitle title="Settings" />
      <TitledSection
        title="Demo clock"
        description={
          <>
            Insurance changes play out over weeks. Move the app's date forward to show what happens later — for example, correcting an endorsement three weeks after it was paid — without waiting. New
            ledger entries are dated with this clock. Premium math never depends on it: charges always come from coverage dates.
          </>
        }
      >
        <p className="text-sm">
          The app currently behaves as if today were <span className="font-medium">{formatDate(asOf.date)}</span>
          {asOf.isOverride ? " (demo clock set)." : " (real date)."}
        </p>
        <DemoClockForm asOf={asOf.date} isOverride={asOf.isOverride} />
      </TitledSection>
      <TitledSection
        title="Demo data"
        description={
          <>
            Three businesses are ready to try: <strong>Maple &amp; Rye</strong> (the debrief — policy and Cyber add-on paid, three weeks later, not yet corrected), <strong>Brightside Coffee</strong> (card
            declined, premium due) and <strong>Harbor Point Studio</strong> (cancelled with a refund). Reset puts everything back, including the demo clock (Nov 22, 2026).
          </>
        }
      >
        <ResetDemo />
      </TitledSection>
    </>
  );
}
