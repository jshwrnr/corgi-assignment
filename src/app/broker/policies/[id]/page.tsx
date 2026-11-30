import type { Metadata } from "next";
import { ArrowLeft, Eye } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Money } from "@/components/money";
import { CoverageTable } from "@/components/policy/coverage-table";
import { LedgerTable } from "@/components/policy/ledger-table";
import { PolicyStatusBadge } from "@/components/policy/status-badge";
import { Button } from "@/components/ui/button";
import { PaymentsList } from "@/components/payments/payments-list";
import { Timeline } from "@/components/policy/timeline";
import { db } from "@/db";
import { daysBetween, formatDate } from "@/domain/dates";
import { requireUser } from "@/server/auth/current-user";
import { getPolicyView } from "@/server/services/policy-view";
import { getAsOfDate } from "@/server/settings";
import { AddEndorsementDialog } from "./add-endorsement-dialog";
import { CancelPolicyDialog } from "./cancel-policy-dialog";
import { RefundCreditDialog } from "./refund-credit-dialog";
import { CoverageRowActions } from "./coverage-row-actions";

export const metadata: Metadata = { title: "Policy" };

function Tile({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl bg-card p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="mt-1 font-heading text-2xl font-medium">{children}</div>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export default async function PolicyPage({ params }: PageProps<"/broker/policies/[id]">) {
  const user = await requireUser("broker");
  const { id } = await params;
  const [view, asOf] = await Promise.all([getPolicyView(db, user, id), getAsOfDate()]);
  if (!view) notFound();
  const { snapshot, balance } = view;

  const charged = snapshot.entries.filter((e) => e.type !== "payment" && e.type !== "refund").reduce((s, e) => s + e.amountCents, 0);
  const paid = -snapshot.entries.filter((e) => e.type === "payment" || e.type === "refund").reduce((s, e) => s + e.amountCents, 0);

  return (
    <>
      <div className="space-y-2">
        <Button asChild variant="ghost" size="sm" className="-ml-1.5 text-muted-foreground">
          <Link href="/broker/policies">
            <ArrowLeft data-icon="inline-start" /> Policies
          </Link>
        </Button>
        <div className="flex flex-wrap items-center gap-3">
          <div className="order-last ml-auto flex flex-wrap gap-2">
            <RefundCreditDialog policyId={snapshot.id} creditCents={balance.creditCents} payments={view.payments} />
            <Button asChild variant="surface">
              <Link href={`/broker/customers/${view.customer.id}/view/billing?policy=${snapshot.id}`}>
                <Eye /> View as customer
              </Link>
            </Button>
            <CancelPolicyDialog snapshot={snapshot} asOf={asOf.date} />
          </div>
          <h1 className="page-title">
            {view.customer.businessName} {view.policyNumber}
          </h1>
          <PolicyStatusBadge status={snapshot.status} />
        </div>
        <p className="text-sm text-muted-foreground">
          Commercial General Liability · {formatDate(snapshot.startOn)} → {formatDate(snapshot.endOn)} ({daysBetween(snapshot.startOn, snapshot.endOn)} days)
          {snapshot.cancelledOn && <> · Cancelled effective {formatDate(snapshot.cancelledOn)}</>}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Tile label="Premium charged" hint="All charges and credits so far">
          <Money cents={charged} />
        </Tile>
        <Tile label="Paid" hint="Payments minus refunds">
          <Money cents={paid} />
        </Tile>
        {balance.creditCents > 0 ? (
          <Tile label="Credit" hint="Paid more than owed">
            <Money cents={balance.creditCents} className="text-success" />
          </Tile>
        ) : (
          <Tile label="Amount due" hint={balance.amountDueCents > 0 ? "Waiting on the customer" : "All paid up"}>
            <Money cents={balance.amountDueCents} className={balance.amountDueCents > 0 ? "text-primary" : undefined} />
          </Tile>
        )}
      </div>

      <section className="space-y-3 rounded-2xl bg-card p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-lg font-medium">Coverage</h2>
            {snapshot.cancelledOn && <p className="text-sm text-muted-foreground">All coverage ended {formatDate(snapshot.cancelledOn)}, when the policy was cancelled. Charges below are what was billed; the ledger shows the credits.</p>}
          </div>
          <AddEndorsementDialog snapshot={snapshot} asOf={asOf.date} />
        </div>
        <CoverageTable lines={snapshot.lines} current={view.lineCurrent} actions={(line) => <CoverageRowActions snapshot={snapshot} line={line} />} />
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <section className="space-y-3 rounded-2xl bg-card p-6">
          <h2 className="font-heading text-lg font-medium">Ledger</h2>
          <LedgerTable entries={snapshot.entries} />
        </section>
        <section className="h-fit space-y-4 rounded-2xl bg-card p-6">
          <h2 className="font-heading text-lg font-medium">History</h2>
          <Timeline events={view.events} />
        </section>
      </div>
      <PaymentsList payments={view.payments} />
    </>
  );
}
