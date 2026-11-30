import { MailX, Plug } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageTitle } from "@/components/page-title";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { db } from "@/db";
import { requireUser } from "@/server/auth/current-user";
import { demoInbox } from "@/server/email/resend-mailer";
import { listIntegrationEvents } from "@/server/services/evidence";
import { IntegrationEventsTable, type ProviderFilter } from "./integration-events-table";

export const metadata: Metadata = { title: "Integrations" };

export default async function IntegrationsPage({ searchParams }: PageProps<"/broker/integrations">) {
  const user = await requireUser("broker");
  const sp = await searchParams;
  // Filtering happens in the table, so fetch every provider; ?provider= only preselects the filter.
  const events = await listIntegrationEvents(db, user, { limit: 500 });
  const initialProvider: ProviderFilter = sp.provider === "stripe" || sp.provider === "resend" ? sp.provider : "all";

  return (
    <>
      <PageTitle title="Integrations" description="Every Stripe webhook received and every email sent through Resend — the record behind each payment, refund and notice." />
      {!demoInbox() && (
        <Alert variant="destructive">
          <MailX />
          <AlertTitle>Emails are switched off</AlertTitle>
          <AlertDescription>EMAIL_TO_OVERRIDE isn&apos;t set on this deployment, so no Resend sends will appear below.</AlertDescription>
        </Alert>
      )}
      {events.length >= 500 && <p className="text-xs text-muted-foreground">Showing the latest 500 events.</p>}
      {events.length === 0 ? (
        <EmptyState icon={Plug} title="No events yet." description="Payments, refunds and emails will be logged here as they happen." />
      ) : (
        <IntegrationEventsTable events={events} initialProvider={initialProvider} />
      )}
    </>
  );
}
