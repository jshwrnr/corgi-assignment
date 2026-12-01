import type { Cents } from "./money";
import { err, ok, type Result } from "./result";

export interface RefundablePayment {
  paymentId: string;
  amountCents: Cents;
  refundedCents: Cents;
  succeededAt: string;
}

/** Splits a refund across succeeded payments, newest first, each capped at what's left to refund. */
export function allocateRefund(
  amountCents: Cents,
  payments: RefundablePayment[],
): Result<{ paymentId: string; amountCents: Cents }[]> {
  if (amountCents <= 0) return err("nothing_to_refund", "There's nothing to refund.");
  const available = payments.reduce((s, p) => s + Math.max(0, p.amountCents - p.refundedCents), 0);
  if (amountCents > available) return err("exceeds_refundable", "The refund is larger than what was paid.");

  const newestFirst = [...payments].sort((a, b) => b.succeededAt.localeCompare(a.succeededAt));
  const parts: { paymentId: string; amountCents: Cents }[] = [];
  let remaining = amountCents;
  for (const p of newestFirst) {
    if (remaining === 0) break;
    const take = Math.min(remaining, Math.max(0, p.amountCents - p.refundedCents));
    if (take > 0) {
      parts.push({ paymentId: p.paymentId, amountCents: take });
      remaining -= take;
    }
  }
  return ok(parts);
}

/** A payment or refund as the refund planner sees it. Database rows (dates as ISO strings) and page views both fit. */
export interface RefundPlannerPayment {
  id: string;
  direction: "in" | "out";
  status: "pending" | "processing" | "succeeded" | "failed";
  amountCents: Cents;
  stripePaymentIntentId: string | null;
  stripeRefundId: string | null;
  /** For refunds: the payment the money goes back to. */
  refundsPaymentId: string | null;
  succeededAt: string | null;
  createdAt: string;
}

export interface RefundPart {
  sourcePaymentId: string;
  paymentIntentId: string;
  amountCents: Cents;
}

/**
 * `retry`: resend refunds Stripe never answered (no `re_` id). They keep their Stripe idempotency key, so Stripe
 * returns a refund it already made instead of refunding twice. `new`: split the credit across the Stripe payments.
 */
export type RefundPlan = { kind: "retry"; parts: (RefundPart & { refundPaymentId: string })[] } | { kind: "new"; parts: RefundPart[] };

/**
 * What refunding a policy's credit would send to Stripe. Shared by the broker's preview and the server, which runs it
 * again under the policy lock and records the parts before calling Stripe.
 */
export function planRefund(creditCents: Cents, payments: RefundPlannerPayment[]): Result<RefundPlan> {
  const intentOf = (paymentId: string | null) => payments.find((p) => p.id === paymentId)?.stripePaymentIntentId ?? null;
  const refunds = payments.filter((p) => p.direction === "out");

  const unanswered = refunds.filter((r) => r.status === "pending" && !r.stripeRefundId && intentOf(r.refundsPaymentId));
  if (unanswered.length > 0) {
    return ok({
      kind: "retry",
      parts: unanswered.map((r) => ({ refundPaymentId: r.id, sourcePaymentId: r.refundsPaymentId!, paymentIntentId: intentOf(r.refundsPaymentId)!, amountCents: r.amountCents })),
    });
  }
  if (refunds.some((r) => r.status === "pending")) return err("refund_pending", "A refund is already on its way. Wait for Stripe to confirm it.");
  if (creditCents <= 0) return err("nothing_to_refund", "There's no credit to refund.");

  const paid = payments.filter((p) => p.direction === "in" && p.status === "succeeded" && p.stripePaymentIntentId);
  const refundedFrom = (id: string) =>
    refunds.filter((r) => r.refundsPaymentId === id && (r.status === "pending" || r.status === "succeeded")).reduce((s, r) => s + r.amountCents, 0);
  const split = allocateRefund(
    creditCents,
    paid.map((p) => ({ paymentId: p.id, amountCents: p.amountCents, refundedCents: refundedFrom(p.id), succeededAt: p.succeededAt ?? p.createdAt })),
  );
  if (!split.ok) return split;
  return ok({
    kind: "new",
    parts: split.value.map((s) => ({ sourcePaymentId: s.paymentId, paymentIntentId: paid.find((p) => p.id === s.paymentId)!.stripePaymentIntentId!, amountCents: s.amountCents })),
  });
}
