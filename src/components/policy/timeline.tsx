import { Ban, CalendarCog, CircleX, CreditCard, FilePlus2, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";
import { COVERAGES } from "@/domain/catalog";
import { formatDate } from "@/domain/dates";
import { formatUSD } from "@/domain/money";
import type { CoverageCode } from "@/domain/types";
import type { PolicyEventView } from "@/server/services/policy-view";

type Obj = Record<string, unknown>;
const o = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const name = (code: unknown) => (typeof code === "string" && code in COVERAGES ? COVERAGES[code as CoverageCode].name : "Coverage");
const date = (v: unknown) => (typeof v === "string" ? formatDate(v) : "—");
const usd = (v: unknown) => (typeof v === "number" ? formatUSD(v) : "—");
/** Seeded demo payments never went through Stripe; say so rather than claim they did. */
const via = (stripeId: unknown) => (typeof stripeId === "string" && stripeId.includes("_seed_") ? "(seeded demo — no money moved)" : "via Stripe");

export function describeEvent(e: PolicyEventView): { icon: typeof ShieldCheck; title: string; detail?: string } {
  const before = o(e.before);
  const after = o(e.after);
  switch (e.type) {
    case "policy_issued":
      return { icon: ShieldCheck, title: "Policy issued", detail: `${date(after.startOn)} → ${date(after.endOn)} · ${usd(after.totalCents)} premium` };
    case "endorsement_added":
      return { icon: FilePlus2, title: `${name(after.coverageCode)} added`, detail: `Effective ${date(after.effectiveOn)} · ${usd(after.chargeCents)}` };
    case "endorsement_corrected":
      return {
        icon: CalendarCog,
        title: `${name(after.coverageCode)} effective date corrected`,
        detail: `${date(before.effectiveOn)} → ${date(after.effectiveOn)} · ${usd(before.chargeCents)} → ${usd(after.chargeCents)}`,
      };
    case "endorsement_voided":
      return { icon: Trash2, title: `${name(before.coverageCode)} removed`, detail: `Reversed ${usd(before.chargeCents)}` };
    case "policy_cancelled":
      return { icon: Ban, title: "Policy cancelled", detail: `Effective ${date(after.cancelOn)} · ${usd(after.totalCreditCents)} unearned premium returned` };
    case "payment_succeeded":
      return { icon: CreditCard, title: "Payment received", detail: `${usd(after.amountCents)} ${after.method === "bank" ? "by bank transfer" : "by card"} ${via(after.stripePaymentIntentId)}` };
    case "payment_failed":
      return { icon: CircleX, title: "Payment failed", detail: usd(after.amountCents) };
    case "refund_succeeded":
      return { icon: RotateCcw, title: "Refund sent", detail: `${usd(after.amountCents)} ${via(after.stripeRefundId)}` };
    default:
      return { icon: ShieldCheck, title: e.type };
  }
}

export function Timeline({ events }: { events: PolicyEventView[] }) {
  return (
    <ol>
      {events.map((e, i) => {
        const d = describeEvent(e);
        const isLast = i === events.length - 1;
        return (
          <li key={e.id} className="flex gap-3">
            <div className="flex shrink-0 flex-col items-center">
              <div className="flex size-8 items-center justify-center rounded-full bg-muted">
                <d.icon className="size-4" />
              </div>
              {!isLast && <div aria-hidden className="my-1.5 w-px flex-1 bg-border" />}
            </div>
            <div className={`min-w-0 space-y-0.5 text-sm ${isLast ? "" : "pb-5"}`}>
              <p className="font-medium">{d.title}</p>
              {d.detail && <p className="text-muted-foreground">{d.detail}</p>}
              {e.reason && <p className="text-muted-foreground">“{e.reason}”</p>}
              <p className="text-xs text-muted-foreground">
                {formatDate(e.effectiveOn)}
                {e.actorName && <> · {e.actorName}</>}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
