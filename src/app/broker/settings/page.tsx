import type { Metadata } from "next";
import { Info } from "lucide-react";
import type { ReactNode } from "react";
import { PageTitle } from "@/components/page-title";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { db } from "@/db";
import { formatDate } from "@/domain/dates";
import { DEMO_ORGANIZATION } from "@/lib/demo-accounts";
import { requireUser } from "@/server/auth/current-user";
import { listOrganizations } from "@/server/services/organizations";
import { getAsOfDateFor } from "@/server/settings";
import { DemoClockForm } from "@/components/demo-clock-form";
import { ResetDemo } from "./reset-demo";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser("broker");
  const [asOf, organizations] = await Promise.all([getAsOfDateFor(user), listOrganizations(db, user)]);
  // The demo businesses live in one organization; only its members can rebuild them.
  const demoOrganization = organizations.find((o) => o.id === DEMO_ORGANIZATION.id);
  return (
    <>
      <PageTitle title="Settings" />
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5 text-base font-semibold">
            Demo clock
            <InfoTip label="About the demo clock">
              Insurance changes play out over weeks, for example correcting an endorsement three weeks after it was paid. New ledger entries are dated with this clock. Premium math never depends on
              it: charges always come from coverage dates.
            </InfoTip>
          </CardTitle>
          <CardDescription>Move the app's date forward to show what happens later, without waiting.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm">
            The app currently behaves as if today were <span className="font-medium">{formatDate(asOf.date)}</span>
            {asOf.isOverride ? " (demo clock set)." : " (real date)."}
          </p>
          <DemoClockForm asOf={asOf.date} isOverride={asOf.isOverride} />
        </CardContent>
      </Card>
      {demoOrganization && (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5 text-base font-semibold">
            Demo data
            <InfoTip label="About the demo businesses">
              <p>
                <strong>Maple &amp; Rye</strong>: the debrief. Policy and Cyber add-on paid, three weeks later, not yet corrected.
              </p>
              <p>
                <strong>Brightside Coffee</strong>: card declined, premium due.
              </p>
              <p>
                <strong>Harbor Point Studio</strong>: cancelled with a refund.
              </p>
            </InfoTip>
          </CardTitle>
          <CardDescription>
            {demoOrganization.name} has three businesses ready to try. Reset rebuilds them as seeded and sets the demo clock back to Nov 22, 2026 (or to another organization's latest entry, if that's later). Other organizations
            aren&apos;t touched.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ResetDemo organizationName={demoOrganization.name} />
        </CardContent>
      </Card>
      )}
    </>
  );
}

/** An ⓘ next to a card's title that shows the longer explanation on hover. */
function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" aria-label={label} className="text-muted-foreground hover:text-foreground">
          <Info className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-72 font-normal">
        {/* The tooltip lays its children out in a row, so the text goes in one block of its own. */}
        <div className="space-y-1.5">{children}</div>
      </TooltipContent>
    </Tooltip>
  );
}
