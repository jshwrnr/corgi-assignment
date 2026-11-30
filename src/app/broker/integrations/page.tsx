import { CheckCircle2, CircleAlert, Plug } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageTitle } from "@/components/page-title";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db } from "@/db";
import { cn } from "@/lib/utils";
import { requireUser } from "@/server/auth/current-user";
import { demoInbox } from "@/server/email/resend-mailer";
import { listIntegrationEvents } from "@/server/services/evidence";
import { EventPayloadDialog } from "./event-payload-dialog";
import { TableCard } from "@/components/table-card";

export const metadata: Metadata = { title: "Integrations" };

const when = (iso: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" }).format(new Date(iso));

export default async function IntegrationsPage({ searchParams }: PageProps<"/broker/integrations">) {
  const user = await requireUser("broker");
  const sp = await searchParams;
  const provider = sp.provider === "stripe" || sp.provider === "resend" ? sp.provider : undefined;
  const events = await listIntegrationEvents(db, user, { provider });

  const tabs = [
    { label: "All", href: "/broker/integrations", active: !provider },
    { label: "Stripe", href: "/broker/integrations?provider=stripe", active: provider === "stripe" },
    { label: "Resend", href: "/broker/integrations?provider=resend", active: provider === "resend" },
  ];

  return (
    <>
      <PageTitle title="Integrations" description="Every Stripe webhook received and every email sent through Resend — the record behind each payment, refund and notice." />
      {!demoInbox() && (
        <p className="rounded-xl bg-destructive/10 p-4 text-sm text-destructive">Emails are switched off: EMAIL_TO_OVERRIDE isn't set on this deployment, so no Resend sends will appear below.</p>
      )}
      <nav className="flex w-fit gap-1 rounded-full bg-card p-1 text-sm">
        {tabs.map((t) => (
          <Link key={t.label} href={t.href} className={cn("rounded-full px-4 py-1.5", t.active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
            {t.label}
          </Link>
        ))}
      </nav>
      {events.length >= 200 && <p className="text-xs text-muted-foreground">Showing the latest 200 events.</p>}
      {events.length === 0 ? (
        <EmptyState icon={Plug} title="No events yet." description="Payments, refunds and emails will be logged here as they happen." />
      ) : (
        <TableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Provider</TableHead>
                <TableHead>Event</TableHead>
                <TableHead>Policy</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Received</TableHead>
                <TableHead className="w-0">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.map((e) => {
                const failed = e.type === "email.failed";
                const done = !!e.processedAt && !failed;
                return (
                  <TableRow key={e.id}>
                    <TableCell>
                      <Badge variant="secondary" className={e.provider === "stripe" ? "bg-[#635bff]/10 text-[#635bff]" : "bg-foreground/10"}>
                        {e.provider === "stripe" ? "Stripe" : "Resend"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <p className="font-mono text-xs">{e.type}</p>
                      {e.eventId.startsWith("evt_seed_") && <p className="text-xs text-muted-foreground">Seeded demo data</p>}
                      {failed && <p className="max-w-md truncate text-xs text-destructive">{String((e.payload as { error?: unknown })?.error ?? "")}</p>}
                    </TableCell>
                    <TableCell>
                      {e.policyNumber && e.policyId ? (
                        <Link href={`/broker/policies/${e.policyId}`} className="font-medium text-primary hover:underline">
                          {e.policyNumber}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {failed ? (
                        <span className="flex items-center gap-1 text-destructive">
                          <CircleAlert className="size-3.5" /> Failed
                        </span>
                      ) : done ? (
                        <span className="flex items-center gap-1">
                          <CheckCircle2 className="size-3.5 text-success" /> Processed
                        </span>
                      ) : (
                        <span className="text-muted-foreground">Received</span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">{when(e.receivedAt)}</TableCell>
                    <TableCell className="text-right">
                      <EventPayloadDialog type={e.type} eventId={e.eventId} payload={e.payload} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableCard>
      )}
    </>
  );
}
