import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { payments } from "@/db/schema";
import { computeBalance } from "@/domain/balance";
import type { CalendarDate } from "@/domain/dates";
import { type Cents, formatUSD } from "@/domain/money";
import { allocateRefund } from "@/domain/refunds";
import { err, ok, type Result } from "@/domain/result";
import type { PolicySnapshot } from "@/domain/types";
import { idempotencyKey } from "@/lib/validation";
import type { SessionUser } from "../auth/session";
import type { AppDb, Tx } from "../db-types";
import { postChange } from "../ledger/post";
import { loadPolicySnapshot } from "../ledger/snapshot";
import { RefundRejectedError, type PaymentsGateway } from "../stripe/gateway";
import { STALE_PREVIEW_MESSAGE, withLockedPolicy } from "./locked";

export const refundCreditInput = z.object({ policyId: z.uuid(), expectedCreditCents: z.number().int(), idempotencyKey });

export interface RefundOutcome {
  refundedCents: Cents;
  parts: { refundPaymentId: string; paymentIntentId: string; amountCents: Cents; status: "pending" | "succeeded" | "failed" }[];
}

type Planned = { refundPaymentId: string; paymentIntentId: string; amountCents: Cents }[];

/**
 * Decides, under the policy lock, which refunds to send and records them (pending). Never calls Stripe.
 * A refund whose Stripe call never got an answer (no `re_` id yet) is sent again rather than replaced: it reuses
 * its Stripe idempotency key, so Stripe returns the refund it may already have made instead of refunding twice.
 */
async function planRefunds(tx: Tx, snapshot: PolicySnapshot, expectedCreditCents: Cents | null): Promise<Result<Planned>> {
  const all = await tx.select().from(payments).where(eq(payments.policyId, snapshot.id));
  const intentOf = (paymentId: string | null) => all.find((p) => p.id === paymentId)?.stripePaymentIntentId ?? null;

  const unanswered = all.filter((p) => p.direction === "out" && p.status === "pending" && !p.stripeRefundId && intentOf(p.refundsPaymentId));
  if (unanswered.length > 0) return ok(unanswered.map((r) => ({ refundPaymentId: r.id, paymentIntentId: intentOf(r.refundsPaymentId)!, amountCents: r.amountCents })));
  if (all.some((p) => p.direction === "out" && p.status === "pending")) return err("refund_pending", "A refund is already on its way. Wait for Stripe to confirm it.");

  const credit = -computeBalance(snapshot.entries).balanceCents;
  if (credit <= 0) return err("nothing_to_refund", "There's no credit to refund.");
  if (expectedCreditCents !== null && credit !== expectedCreditCents) return err("stale_preview", STALE_PREVIEW_MESSAGE);

  const paid = all.filter((p) => p.direction === "in" && p.status === "succeeded" && p.stripePaymentIntentId);
  const refundedFrom = (id: string) =>
    all.filter((r) => r.direction === "out" && r.refundsPaymentId === id && (r.status === "pending" || r.status === "succeeded")).reduce((s, r) => s + r.amountCents, 0);
  const split = allocateRefund(
    credit,
    paid.map((p) => ({ paymentId: p.id, amountCents: p.amountCents, refundedCents: refundedFrom(p.id), succeededAt: (p.succeededAt ?? p.createdAt).toISOString() })),
  );
  if (!split.ok) return split;

  const plan: Planned = [];
  for (const part of split.value) {
    const source = paid.find((p) => p.id === part.paymentId)!;
    const [row] = await tx
      .insert(payments)
      .values({ policyId: snapshot.id, direction: "out", amountCents: part.amountCents, status: "pending", refundsPaymentId: source.id })
      .returning({ id: payments.id });
    plan.push({ refundPaymentId: row!.id, paymentIntentId: source.stripePaymentIntentId!, amountCents: part.amountCents });
  }
  return ok(plan);
}

/** Sends planned refunds to Stripe, outside any lock. A refund whose outcome is unknown (no answer) stays pending. */
async function sendRefunds(db: AppDb, gateway: PaymentsGateway, policyId: string, planned: Planned, asOf: CalendarDate): Promise<RefundOutcome> {
  const parts: RefundOutcome["parts"] = [];
  for (const p of planned) {
    try {
      const refund = await gateway.createRefund({ ...p, policyId, idempotencyKey: `refund:${p.refundPaymentId}` });
      await db.update(payments).set({ stripeRefundId: refund.id }).where(eq(payments.id, p.refundPaymentId));
      if (refund.status === "succeeded") {
        await succeedRefund(db, p.refundPaymentId, asOf, refund.id);
        parts.push({ ...p, status: "succeeded" });
      } else if (refund.status === "failed" || refund.status === "canceled") {
        await failRefund(db, p.refundPaymentId, `Stripe reported the refund as ${refund.status}.`);
        parts.push({ ...p, status: "failed" });
      } else {
        parts.push({ ...p, status: "pending" });
      }
    } catch (e) {
      if (e instanceof RefundRejectedError) {
        await failRefund(db, p.refundPaymentId, `Stripe refused the refund: ${e.message}`);
        parts.push({ ...p, status: "failed" });
      } else {
        // Stripe may or may not have made it. Its webhook settles the row; "Refund credit" resends it with the same key.
        parts.push({ ...p, status: "pending" });
      }
    }
  }
  return { refundedCents: parts.filter((p) => p.status !== "failed").reduce((s, p) => s + p.amountCents, 0), parts };
}

/**
 * Spec §5.7: refund the customer's whole credit through Stripe, split across their paid payments newest-first.
 * Refund rows are recorded (pending) under the policy lock; Stripe is called afterwards, one refund per part.
 */
export async function refundCredit(
  db: AppDb,
  gateway: PaymentsGateway,
  actor: SessionUser,
  raw: z.input<typeof refundCreditInput>,
  ctx: { asOf: CalendarDate },
): Promise<Result<RefundOutcome>> {
  if (actor.role !== "broker") return err("forbidden", "Only brokers can send refunds.");
  const parsed = refundCreditInput.safeParse(raw);
  if (!parsed.success) return err("invalid_input", "Something's wrong with this request.");
  const input = parsed.data;

  const planned = await withLockedPolicy<Planned>(db, actor, { policyId: input.policyId, idempotencyKey: input.idempotencyKey, action: "refund_credit" }, (tx, snapshot) =>
    planRefunds(tx, snapshot, input.expectedCreditCents),
  );
  if (!planned.ok) return planned;
  return ok(await sendRefunds(db, gateway, input.policyId, planned.value, ctx.asOf));
}

/**
 * A cancelled policy has no future charges for a credit to pay, so any credit on it goes straight back to the
 * customer. Called when money arrives after cancellation (an old checkout page paid late, a bank debit that cleared).
 * Returns null when there's nothing to refund.
 */
export async function refundCancelledPolicyCredit(db: AppDb, gateway: PaymentsGateway, policyId: string, asOf: CalendarDate): Promise<RefundOutcome | null> {
  const planned = await db.transaction(async (tx) => {
    const snapshot = await loadPolicySnapshot(tx, policyId, { forUpdate: true });
    if (!snapshot || snapshot.status !== "cancelled") return null;
    const plan = await planRefunds(tx, snapshot, null);
    return plan.ok ? plan.value : null;
  });
  return planned && planned.length > 0 ? sendRefunds(db, gateway, policyId, planned, asOf) : null;
}

/** Books a refund into the ledger once Stripe says it succeeded. Safe to call repeatedly. */
/** Returns the policy id when the refund was newly booked, null when it already was. */
export async function succeedRefund(db: AppDb, refundPaymentId: string, asOf: CalendarDate, stripeRefundId?: string | null): Promise<string | null> {
  return db.transaction(async (tx) => {
    const [r] = await tx.select().from(payments).where(and(eq(payments.id, refundPaymentId), eq(payments.direction, "out"))).limit(1).for("update");
    if (!r || r.status === "succeeded") return null;
    const [source] = r.refundsPaymentId ? await tx.select().from(payments).where(eq(payments.id, r.refundsPaymentId)).limit(1) : [];
    const refundId = r.stripeRefundId ?? stripeRefundId ?? null;
    await tx.update(payments).set({ status: "succeeded", succeededAt: new Date(), failureReason: null, stripeRefundId: refundId }).where(eq(payments.id, r.id));
    await postChange(tx, {
      policyId: r.policyId,
      actorId: null,
      asOf,
      event: { type: "refund_succeeded", after: { refundPaymentId: r.id, amountCents: r.amountCents, stripeRefundId: refundId } },
      drafts: [
        {
          type: "refund",
          amountCents: r.amountCents,
          coverageLineId: null,
          reversesEntryId: null,
          paymentId: r.id,
          explanation: {
            label: "Refund",
            text: refundId?.includes("_seed_")
              ? `We refunded ${formatUSD(r.amountCents)} to the card or account you paid with (seeded demo refund — no money moved).`
              : `We refunded ${formatUSD(r.amountCents)} to the card or account you paid with, through Stripe.`,
            formula: "+(amount refunded)",
            inputs: { amountCents: r.amountCents, stripeRefundId: refundId ?? "", refundedFromPaymentIntentId: source?.stripePaymentIntentId ?? "" },
          },
        },
      ],
    });
    return r.policyId;
  });
}

export async function failRefund(db: AppDb, refundPaymentId: string, reason: string) {
  await db
    .update(payments)
    .set({ status: "failed", failureReason: reason })
    .where(and(eq(payments.id, refundPaymentId), eq(payments.direction, "out"), inArray(payments.status, ["pending", "processing"])));
}
