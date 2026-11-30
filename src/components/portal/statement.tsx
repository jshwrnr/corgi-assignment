import { ChevronRight } from "lucide-react";
import { Money } from "@/components/money";
import { describeEvent } from "@/components/policy/timeline";
import { describeEventForCustomer } from "@/domain/customer-copy";
import { formatDate } from "@/domain/dates";
import type { StatementRow } from "@/domain/statement";
import { buildStatementView } from "@/domain/statement-view";
import { cn } from "@/lib/utils";
import type { PolicyEventView, PolicyView } from "@/server/services/policy-view";

const GROUP_TITLES = {
  endorsement_corrected: "Start date corrected",
  endorsement_voided: "Coverage removed",
  policy_cancelled: "Policy cancelled",
} as const;

function Row({ row, events }: { row: StatementRow; events: Map<string, PolicyEventView> }) {
  const { entry, runningBalanceCents, isReversed } = row;
  const event = entry.policyEventId ? events.get(entry.policyEventId) : undefined;
  return (
    <details className="group border-b last:border-b-0">
      <summary className="flex cursor-pointer list-none items-start gap-3 py-3 [&::-webkit-details-marker]:hidden">
        <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
        <span className="w-24 shrink-0 text-sm tabular-nums text-muted-foreground">{formatDate(entry.effectiveOn)}</span>
        <span className={cn("flex-1 text-sm font-medium", isReversed && "text-muted-foreground line-through")}>
          {entry.explanation.label}
          {isReversed && <span className="ml-2 text-xs font-normal no-underline">(reversed)</span>}
        </span>
        <Money cents={entry.amountCents} className={cn("w-28 text-right text-sm", isReversed && "text-muted-foreground line-through")} />
        <Money cents={runningBalanceCents} className="hidden w-28 text-right text-sm text-muted-foreground sm:inline" />
      </summary>
      <div className="mb-3 ml-7 space-y-1.5 rounded-xl bg-muted p-4 text-sm">
        <p>{entry.explanation.text}</p>
        <p className="text-xs text-muted-foreground">Formula: {entry.explanation.formula}</p>
        {event && (
          <p className="text-xs text-muted-foreground">
            From: {describeEvent(event).title} on {formatDate(event.effectiveOn)}
            {event.actorName && ` by ${event.actorName}`}
          </p>
        )}
        {entry.paymentId && (
          <p className="text-xs text-muted-foreground">
            Stripe reference: <span className="font-mono">{String(entry.explanation.inputs.stripeRefundId || entry.explanation.inputs.stripePaymentIntentId || entry.paymentId)}</span>
          </p>
        )}
        <p className="text-xs text-muted-foreground">Ledger entry {entry.id.slice(0, 8)}</p>
      </div>
    </details>
  );
}

/** Every charge, credit, payment and refund, in order, each expandable to its calculation and the action behind it. */
export function Statement({ view }: { view: PolicyView }) {
  const events = new Map(view.events.map((e) => [e.id, e]));
  const items = buildStatementView(view.snapshot.entries, view.events);
  return (
    <section className="space-y-3 rounded-2xl bg-card p-6">
      <div className="flex items-baseline justify-between">
        <h2 className="font-heading text-lg font-medium">Statement</h2>
        <p className="text-xs text-muted-foreground">Tap a line to see how it was calculated.</p>
      </div>
      <div className="hidden gap-3 border-b pb-2 text-xs text-muted-foreground sm:flex">
        <span className="w-4" />
        <span className="w-24">Date</span>
        <span className="flex-1">Description</span>
        <span className="w-28 text-right">Amount</span>
        <span className="w-28 text-right">Balance</span>
      </div>
      <div>
        {items.map((item) =>
          item.kind === "entry" ? (
            <Row key={item.row.entry.id} row={item.row} events={events} />
          ) : (
            <div key={item.eventId} className="my-3 rounded-xl border border-primary/20 bg-primary/[0.03] px-3 pt-3">
              <div className="space-y-1 px-1 pb-2 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-medium">{GROUP_TITLES[item.eventType]}</p>
                  <p className="text-xs text-muted-foreground">
                    Net change <Money cents={item.netCents} signed className="font-medium text-foreground" />
                  </p>
                </div>
                {events.get(item.eventId) && <p className="text-muted-foreground">{describeEventForCustomer(events.get(item.eventId)!)}</p>}
                {item.reason && <p className="text-xs text-muted-foreground">Reason: “{item.reason}”</p>}
              </div>
              {item.rows.map((row) => (
                <Row key={row.entry.id} row={row} events={events} />
              ))}
            </div>
          ),
        )}
      </div>
    </section>
  );
}
