import type { Metadata } from "next";
import { PageTitle } from "@/components/page-title";
import { formatDate } from "@/domain/dates";
import { requireUser } from "@/server/auth/current-user";
import { getAsOfDate } from "@/server/settings";
import { DemoClockForm } from "./demo-clock-form";
import { ResetDemo } from "./reset-demo";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireUser("broker");
  const asOf = await getAsOfDate();
  return (
    <>
      <PageTitle lead="Demo" highlight="Settings." />
      <section className="space-y-4 rounded-2xl bg-card p-6">
        <div className="space-y-1">
          <h2 className="font-heading text-lg font-medium">Demo clock</h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Insurance changes play out over weeks. Move the app's date forward to show what happens later — for example, correcting an endorsement three weeks after it was paid — without waiting. New
            ledger entries are dated with this clock. Premium math never depends on it: charges always come from coverage dates.
          </p>
        </div>
        <p className="text-sm">
          The app currently behaves as if today were <span className="font-medium">{formatDate(asOf.date)}</span>
          {asOf.isOverride ? " (demo clock set)." : " (real date)."}
        </p>
        <DemoClockForm asOf={asOf.date} isOverride={asOf.isOverride} />
      </section>
      <section className="space-y-4 rounded-2xl bg-card p-6">
        <div className="space-y-1">
          <h2 className="font-heading text-lg font-medium">Demo data</h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Three businesses are ready to try: <strong>Maple &amp; Rye</strong> (the debrief — policy and Cyber add-on paid, three weeks later, not yet corrected), <strong>Brightside Coffee</strong> (card
            declined, premium due) and <strong>Harbor Point Studio</strong> (cancelled with a refund). Reset puts everything back, including the demo clock (Nov 22, 2026).
          </p>
        </div>
        <ResetDemo />
      </section>
    </>
  );
}
