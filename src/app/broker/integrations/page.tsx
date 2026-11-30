import { CheckCircle2, CircleAlert, Plug } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageTitle } from "@/components/page-title";
import { Badge } from "@/components/ui/badge";
import { db } from "@/db";
import { cn } from "@/lib/utils";
import { requireUser } from "@/server/auth/current-user";
import { demoInbox } from "@/server/email/resend-mailer";
import { listIntegrationEvents } from "@/server/services/evidence";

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
      <PageTitle lead="Integration" highlight="Events." description="Every Stripe webhook received and every email sent through Resend — the record behind each payment, refund and notice." />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl bg-card p-5 text-sm">
          <p className="font-medium">Stripe — live (test mode)</p>
          <p className="text-muted-foreground">Checkout payments (card, US bank account), refunds, signed webhooks.</p>
        </div>
        <div className="rounded-2xl bg-card p-5 text-sm">
          <p className="font-medium">Resend — live (test sender)</p>
          <p className="text-muted-foreground">Customer notices, delivered to one demo inbox because customers are fictional.</p>
        </div>
        <div className="rounded-2xl bg-card p-5 text-sm">
          <p className="font-medium">Simulated</p>
          <p className="text-muted-foreground">The demo clock, seeded customers and the price list.</p>
        </div>
      </div>
      {!demoInbox() && (
        <p className="rounded-2xl bg-destructive/10 p-4 text-sm text-destructive">Emails are switched off: EMAIL_TO_OVERRIDE isn't set on this deployment, so no Resend sends will appear below.</p>
      )}
      <nav className="flex gap-1 rounded-full bg-card p-1 text-sm">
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
        <ul className="space-y-2">
          {events.map((e) => {
            const failed = e.type === "email.failed";
            const done = !!e.processedAt && !failed;
            return (
              <li key={e.id}>
                <details className="group rounded-2xl bg-card">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-5 py-4 text-sm [&::-webkit-details-marker]:hidden">
                    <Badge variant="secondary" className={e.provider === "stripe" ? "bg-[#635bff]/10 text-[#635bff]" : "bg-foreground/10"}>
                      {e.provider === "stripe" ? "Stripe" : "Resend"}
                    </Badge>
                    <span className="font-mono text-xs">{e.type}</span>
                    {e.eventId.startsWith("evt_seed_") && <Badge variant="outline">Seeded demo data</Badge>}
                    {e.type === "email.failed" && <span className="text-xs text-destructive">{String((e.payload as { error?: unknown })?.error ?? "")}</span>}
                    {e.policyNumber && e.policyId && (
                      <Link href={`/broker/policies/${e.policyId}`} className="text-xs text-primary hover:underline">
                        {e.policyNumber}
                      </Link>
                    )}
                    <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
                      {failed ? <CircleAlert className="size-3.5 text-destructive" /> : done ? <CheckCircle2 className="size-3.5 text-success" /> : null}
                      {when(e.receivedAt)}
                    </span>
                  </summary>
                  <div className="space-y-2 border-t px-5 py-4">
                    <p className="font-mono text-xs text-muted-foreground">id {e.eventId}</p>
                    <pre className="max-h-96 overflow-auto rounded-xl bg-muted p-3 text-xs">{JSON.stringify(e.payload, null, 2)}</pre>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
