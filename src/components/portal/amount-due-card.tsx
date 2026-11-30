import Link from "next/link";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { amountDueBreakdown } from "@/domain/breakdown";
import { creditNote } from "@/domain/customer-copy";
import { PayButton } from "./pay-button";
import type { PolicyView } from "@/server/services/policy-view";
import { cn } from "@/lib/utils";

/** The big "what do I owe and why" card. `compact` is the version on the Coverage page. */
export function AmountDueCard({ view, readOnly, compact, billingHref, replaceNav }: { view: PolicyView; readOnly?: boolean; compact?: boolean; billingHref?: string; replaceNav?: boolean }) {
  const { balance } = view;
  const breakdown = compact ? null : amountDueBreakdown(view.snapshot);
  const isCredit = balance.creditCents > 0;
  const amount = isCredit ? balance.creditCents : balance.amountDueCents;
  const title = isCredit ? "Your credit" : balance.amountDueCents > 0 ? "Amount due" : "You're all paid up";
  const processing = view.payments.find((p) => p.direction === "in" && p.status === "processing");

  return (
    <section className="space-y-4 rounded-xl bg-card p-5 ring-1 ring-foreground/10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{title}</p>
          <p className={cn("text-4xl font-semibold tracking-tight", isCredit ? "text-success" : balance.amountDueCents > 0 ? "text-primary" : undefined)}>
            <Money cents={amount} />
          </p>
          {isCredit && <p className="mt-1 max-w-md text-sm text-muted-foreground">{creditNote(view.snapshot.status)}</p>}
        </div>
        {processing && (
          <p className="max-w-xs text-right text-sm text-warning">
            Bank payment of <Money cents={processing.amountCents} /> is processing. Bank transfers can take a few days; this updates when Stripe confirms it.
          </p>
        )}
        {!readOnly && !compact && !processing && balance.amountDueCents > 0 && (
          <PayButton policyId={view.snapshot.id} amountCents={balance.amountDueCents} />
        )}
        {compact && billingHref && (
          <Button asChild variant="outline">
            <Link href={billingHref} replace={replaceNav}>
              See statement
            </Link>
          </Button>
        )}
      </div>
      {breakdown && (
        <div className="space-y-2 border-t pt-4 text-sm">
          <p className="font-medium">Why this amount</p>
          {breakdown.lines.map((l, i) => (
            <div key={`${l.label}-${i}`} className="flex items-start justify-between gap-4">
              <div>
                <p>{l.label}</p>
                {l.detail && <p className="text-xs text-muted-foreground">{l.detail}</p>}
              </div>
              <Money cents={l.cents} />
            </div>
          ))}
          <div className="flex justify-between border-t pt-2 font-medium">
            <span>{breakdown.totalCents < 0 ? "Credit" : "Total"}</span>
            <Money cents={Math.abs(breakdown.totalCents)} />
          </div>
        </div>
      )}
    </section>
  );
}
