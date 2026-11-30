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
