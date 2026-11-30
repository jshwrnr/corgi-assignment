import Link from "next/link";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { amountDueBreakdown } from "@/domain/breakdown";
import type { PolicyView } from "@/server/services/policy-view";
import { cn } from "@/lib/utils";

/** The big "what do I owe and why" card. `compact` is the version on the Coverage page. */
export function AmountDueCard({ view, readOnly, compact, billingHref }: { view: PolicyView; readOnly?: boolean; compact?: boolean; billingHref?: string }) {
  const { balance } = view;
  const breakdown = amountDueBreakdown(view.snapshot);
  const isCredit = balance.creditCents > 0;
  const amount = isCredit ? balance.creditCents : balance.amountDueCents;
  const title = isCredit ? "Your credit" : balance.amountDueCents > 0 ? "Amount due" : "You're all paid up";

  return (
    <section className="space-y-4 rounded-2xl bg-card p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{title}</p>
          <p className={cn("font-heading text-4xl font-medium", isCredit ? "text-success" : balance.amountDueCents > 0 ? "text-primary" : undefined)}>
            <Money cents={amount} />
          </p>
          {isCredit && <p className="mt-1 max-w-md text-sm text-muted-foreground">You paid more than you owe. This credit goes toward future charges, or your broker can refund it to you.</p>}
        </div>
        {!readOnly && !compact && balance.amountDueCents > 0 && (
          <div className="text-right">
            <Button size="lg" disabled>
              Pay <Money cents={balance.amountDueCents} />
            </Button>
            <p className="mt-1 text-xs text-muted-foreground">Online payment arrives in the next update.</p>
          </div>
        )}
        {compact && billingHref && (
          <Button asChild variant="outline">
            <Link href={billingHref}>See statement</Link>
          </Button>
        )}
      </div>
      {!compact && (
        <div className="space-y-2 border-t pt-4 text-sm">
          <p className="font-medium">Why this amount</p>
          {breakdown.lines.map((l) => (
            <div key={l.label} className="flex items-start justify-between gap-4">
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
