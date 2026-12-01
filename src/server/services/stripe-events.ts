import { eq } from "drizzle-orm";
import { z } from "zod";
import { integrationEvents, payments, policies } from "@/db/schema";
import type { CalendarDate } from "@/domain/dates";
import { redactEmailsDeep } from "@/lib/redact";
import { formatUSD } from "@/domain/money";
import type { AppDb, Tx } from "../db-types";
import { postChange } from "../ledger/post";
import { organizationOfPolicy } from "./organization-of-policy";
import type { PaymentsGateway } from "../stripe/gateway";
import { failRefund, refundCancelledPolicyCredit, succeedRefund } from "./refunds";

/** The parts of a Stripe event we read. */
export interface StripeEventLike {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
}

type Obj = Record<string, unknown>;
const meta = (o: Obj): Obj => (o.metadata && typeof o.metadata === "object" ? (o.metadata as Obj) : {});
const uuid = (v: unknown) => (z.uuid().safeParse(v).success ? (v as string) : null);
const str = (v: unknown) => (typeof v === "string" ? v : null);

function paymentIdOf(o: Obj): string | null {
  return uuid(meta(o).paymentId) ?? uuid(meta(o).refundPaymentId) ?? uuid(o.client_reference_id);
}

async function lockPayment(tx: Tx, paymentId: string) {
  const [payment] = await tx.select().from(payments).where(eq(payments.id, paymentId)).limit(1).for("update");
  if (!payment) return null;
  // Lock the policy too, so a payment can't interleave with a broker's change.
  await tx.select({ id: policies.id }).from(policies).where(eq(policies.id, payment.policyId)).for("update");
  return payment;
}

async function succeed(db: AppDb, paymentId: string, details: { paymentIntentId: string | null; method: "card" | "bank" }, asOf: CalendarDate): Promise<string | null> {
  return db.transaction(async (tx) => {
    const p = await lockPayment(tx, paymentId);
    if (!p || p.direction !== "in" || p.status === "succeeded") return null;
    await tx
      .update(payments)
      .set({ status: "succeeded", succeededAt: new Date(), failureReason: null, stripePaymentIntentId: details.paymentIntentId ?? p.stripePaymentIntentId })
      .where(eq(payments.id, p.id));
    const how = details.method === "card" ? "by card" : "by bank transfer (ACH)";
    await postChange(tx, {
      policyId: p.policyId,
      actorId: null,
      asOf,
      event: { type: "payment_succeeded", after: { paymentId: p.id, amountCents: p.amountCents, method: details.method, stripePaymentIntentId: details.paymentIntentId } },
      drafts: [
        {
          type: "payment",
          amountCents: -p.amountCents,
          coverageLineId: null,
          reversesEntryId: null,
          paymentId: p.id,
          explanation: {
            label: details.method === "card" ? "Payment — card" : "Payment — bank transfer",
            text: details.paymentIntentId?.includes("_seed_")
              ? `You paid ${formatUSD(p.amountCents)} ${how} (seeded demo payment — no money moved).`
              : `You paid ${formatUSD(p.amountCents)} ${how} through Stripe.`,
            formula: "−(amount paid)",
            inputs: { amountCents: p.amountCents, method: details.method, stripePaymentIntentId: details.paymentIntentId ?? "", stripeCheckoutSessionId: p.stripeCheckoutSessionId ?? "" },
          },
        },
      ],
    });
    return p.policyId;
  });
}

async function markProcessing(db: AppDb, paymentId: string, paymentIntentId: string | null) {
  await db.transaction(async (tx) => {
    const p = await lockPayment(tx, paymentId);
    if (!p || p.status === "succeeded" || p.status === "processing") return;
    // Only a declined card can come back to life (Stripe keeps that Checkout open); bank failures, expiries and replaced pages can't.
    if (p.status === "failed" && p.failureKind !== "declined") return;
    await tx.update(payments).set({ status: "processing", failureReason: null, stripePaymentIntentId: paymentIntentId ?? p.stripePaymentIntentId }).where(eq(payments.id, p.id));
  });
}

type FailureKind = "declined" | "bank_failed" | "expired";

async function fail(db: AppDb, paymentId: string, kind: FailureKind, reason: string, asOf: CalendarDate, opts: { onlyIfPending?: boolean } = {}) {
  await db.transaction(async (tx) => {
    const p = await lockPayment(tx, paymentId);
    if (!p || p.status === "succeeded" || p.status === "failed") return;
    if (kind === "expired") await tx.update(payments).set({ checkoutClosedAt: new Date() }).where(eq(payments.id, p.id));
    if (opts.onlyIfPending && p.status !== "pending") return;
    // A payment that was processing was a bank debit whose Checkout page is already complete. However its failure
    // arrives (the payment intent's event can beat the session's), it's a bank failure, not a retryable card decline.
    const finalKind: FailureKind = p.status === "processing" && kind === "declined" ? "bank_failed" : kind;
    await tx.update(payments).set({ status: "failed", failureKind: finalKind, failureReason: reason }).where(eq(payments.id, p.id));
    await postChange(tx, {
      policyId: p.policyId,
      actorId: null,
      asOf,
      event: { type: "payment_failed", reason, after: { paymentId: p.id, amountCents: p.amountCents } },
      drafts: [],
    });
  });
}

/**
 * Applies one Stripe webhook event. Every event is stored first (`integration_events`, unique by event id),
 * so a repeated delivery is recognised and skipped. Payment rows only move forward: succeeded is final.
 */
/** Called after a payment or refund really changed state (never for duplicates). */
export interface PaymentNotifications {
  paymentReceived(policyId: string, paymentId: string): Promise<void>;
  refundSent(policyId: string, refundPaymentId: string): Promise<void>;
}

export async function handleStripeEvent(
  db: AppDb,
  event: StripeEventLike,
  ctx: { asOf: CalendarDate },
  notify?: PaymentNotifications,
  /** Used to refund money that arrives on an already-cancelled policy. Without it (seeding), no refund is sent. */
  gateway?: PaymentsGateway,
): Promise<{ duplicate: boolean }> {
  const o = event.data.object;
  const paymentId = paymentIdOf(o);
  const eventPolicyId = uuid(meta(o).policyId);
  const [stored] = await db
    .insert(integrationEvents)
    .values({ provider: "stripe", eventId: event.id, type: event.type, payload: redactEmailsDeep(event) as unknown as Obj, policyId: eventPolicyId, paymentId, organizationId: organizationOfPolicy(eventPolicyId) })
    .onConflictDoNothing()
    .returning({ id: integrationEvents.id });
  let eventRowId = stored?.id;
  if (!eventRowId) {
    // Seen before. If it was never finished (a crash mid-way), process it now — the handlers are safe to repeat.
    const [existing] = await db.select().from(integrationEvents).where(eq(integrationEvents.eventId, event.id)).limit(1);
    if (!existing || existing.processedAt) return { duplicate: true };
    eventRowId = existing.id;
  }

  /** A payment was booked. If the policy was cancelled meanwhile, the money it leaves over goes straight back. */
  /**
   * After a success event: tell the customer if the payment was newly booked, then, on every delivery (so a retried
   * webhook finishes the job), refund what a cancelled policy no longer needs. The refund check is safe to repeat.
   */
  const afterPayment = async (newlyBookedPolicyId: string | null) => {
    if (newlyBookedPolicyId) await notify?.paymentReceived(newlyBookedPolicyId, paymentId!);
    if (!gateway) return;
    const [p] = await db.select({ policyId: payments.policyId, status: payments.status }).from(payments).where(eq(payments.id, paymentId!)).limit(1);
    if (!p || p.status !== "succeeded") return;
    const refund = await refundCancelledPolicyCredit(db, gateway, p.policyId, ctx.asOf);
    for (const part of refund?.parts ?? []) if (part.status === "succeeded") await notify?.refundSent(p.policyId, part.refundPaymentId);
  };

  if (paymentId) {
    switch (event.type) {
      case "checkout.session.completed":
        if (o.payment_status === "paid") {
          const policyId = await succeed(db, paymentId, { paymentIntentId: str(o.payment_intent), method: "card" }, ctx.asOf);
          await afterPayment(policyId);
        } else await markProcessing(db, paymentId, str(o.payment_intent));
        break;
      case "checkout.session.async_payment_succeeded": {
        const policyId = await succeed(db, paymentId, { paymentIntentId: str(o.payment_intent), method: "bank" }, ctx.asOf);
        await afterPayment(policyId);
        break;
      }
      case "checkout.session.async_payment_failed":
        await fail(db, paymentId, "bank_failed", "The bank payment didn't go through.", ctx.asOf);
        break;
      case "checkout.session.expired":
        await fail(db, paymentId, "expired", "The checkout page expired before payment.", ctx.asOf, { onlyIfPending: true });
        break;
      case "refund.created":
      case "refund.updated":
        if (o.status === "succeeded") {
          const policyId = await succeedRefund(db, paymentId, ctx.asOf, str(o.id));
          if (policyId) await notify?.refundSent(policyId, paymentId);
        }
        else if (o.status === "failed" || o.status === "canceled") await failRefund(db, paymentId, `Stripe reported the refund as ${o.status}.`);
        break;
      case "payment_intent.payment_failed": {
        const lastError = o.last_payment_error as Obj | undefined;
        await fail(db, paymentId, "declined", str(lastError?.message) ?? "The payment was declined.", ctx.asOf);
        break;
      }
    }
  }

  await db.update(integrationEvents).set({ processedAt: new Date() }).where(eq(integrationEvents.id, eventRowId));
  return { duplicate: false };
}
