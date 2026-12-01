import { eq } from "drizzle-orm";
import { z } from "zod";
import { policies } from "@/db/schema";
import { type CancellationPreview, planCancellation } from "@/domain/cancellation";
import type { CalendarDate } from "@/domain/dates";
import { err, ok, type Result } from "@/domain/result";
import { calendarDate, idempotencyKey, invalidInput, reason } from "@/lib/validation";
import type { SessionUser } from "../auth/session";
import type { AppDb } from "../db-types";
import { postChange } from "../ledger/post";
import { loadPolicySnapshot } from "../ledger/snapshot";
import { STALE_PREVIEW_MESSAGE, withLockedPolicy } from "./locked";
import { recordRefunds } from "./refunds";

export const cancelPolicyInput = z.object({
  policyId: z.uuid(),
  cancelOn: calendarDate,
  reason,
  expectedTotalCreditCents: z.number().int(),
  idempotencyKey,
});

/** Pro-rata credit of unearned premium (spec §5.8), and the refund of any credit left, recorded for the cancel action to send. */
export async function cancelPolicy(
  db: AppDb,
  actor: SessionUser,
  raw: z.input<typeof cancelPolicyInput>,
  ctx: { asOf: CalendarDate },
): Promise<Result<CancellationPreview>> {
  if (actor.role !== "broker") return err("forbidden", "Only brokers can cancel policies.");
  const parsed = cancelPolicyInput.safeParse(raw);
  if (!parsed.success) return invalidInput(parsed.error);
  const input = parsed.data;

  return withLockedPolicy(db, actor, { policyId: input.policyId, idempotencyKey: input.idempotencyKey, action: "cancel_policy" }, async (tx, snapshot) => {
    const plan = planCancellation(snapshot, { cancelOn: input.cancelOn });
    if (!plan.ok) return plan;
    if (plan.value.preview.totalCreditCents !== input.expectedTotalCreditCents) return err("stale_preview", STALE_PREVIEW_MESSAGE);
    const p = plan.value.preview;
    await postChange(tx, {
      policyId: snapshot.id,
      actorId: actor.userId,
      asOf: ctx.asOf,
      event: {
        type: "policy_cancelled",
        reason: input.reason,
        before: { status: "active", balanceCents: p.balanceBeforeCents },
        after: { cancelOn: input.cancelOn, totalCreditCents: p.totalCreditCents, balanceCents: p.balanceAfterCents, refundDueCents: p.refundDueCents },
      },
      drafts: plan.value.entries,
    });
    await tx.update(policies).set({ status: "cancelled", cancelledOn: input.cancelOn }).where(eq(policies.id, snapshot.id));
    // Whatever was paid beyond the earned premium goes back. The refund is recorded (pending) in this transaction, so
    // it can't be lost if the process dies before Stripe is called; the cancel action sends it straight after, and
    // the broker's "Retry refund" resends it otherwise. If it can't be planned, the credit stays visible to refund by hand.
    if (p.refundDueCents > 0) {
      const cancelled = await loadPolicySnapshot(tx, snapshot.id);
      if (cancelled) await recordRefunds(tx, cancelled, p.refundDueCents);
    }
    return ok(p);
  });
}
