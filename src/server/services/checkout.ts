import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { payments } from "@/db/schema";
import { err, ok, type Result } from "@/domain/result";
import { idempotencyKey } from "@/lib/validation";
import type { SessionUser } from "../auth/session";
import type { AppDb, Tx } from "../db-types";
import type { PaymentsGateway } from "../stripe/gateway";
import { withLockedPolicy } from "./locked";
import { getPolicyView } from "./policy-view";

export const startCheckoutInput = z.object({ policyId: z.uuid(), idempotencyKey });

/** A Checkout page we created is reused for this long (Stripe expires it after 60 minutes). */
const REUSE_FOR_MS = 50 * 60 * 1000;
/** A payment row that never got its Checkout page (crash mid-request) is retried after this. */
const STUCK_AFTER_MS = 30 * 1000;

type PaymentRow = typeof payments.$inferSelect;
const age = (p: PaymentRow) => Date.now() - p.createdAt.getTime();

/** Checkout pages that could still take money: open ones we created, and declined ones (Stripe keeps those open). */
function payableSessions(rows: PaymentRow[]) {
  return rows.filter(
    (p) =>
      p.direction === "in" &&
      p.stripeCheckoutSessionId &&
      !p.checkoutClosedAt &&
      (p.status === "pending" || (p.status === "failed" && p.failureKind === "declined")),
  );
}

type Decision =
  | { kind: "reuse"; url: string }
  | { kind: "close"; sessions: { paymentId: string; sessionId: string }[] }
  | { kind: "create"; paymentId: string; amountCents: number; policyNumber: string };

/** Decides, under the policy lock, what to do. Never calls Stripe. */
async function decide(tx: Tx, actor: SessionUser, policyId: string, entriesBalance: number): Promise<Result<Decision>> {
  const rows = await tx.select().from(payments).where(eq(payments.policyId, policyId));
  if (rows.some((p) => p.direction === "in" && p.status === "processing")) {
    return err("payment_processing", "A bank payment is still processing. You can pay again if it fails.");
  }
  const due = entriesBalance;

  // A page that matches today's amount and isn't too old is simply reopened.
  const reusable = payableSessions(rows).find((p) => p.status === "pending" && p.amountCents === due && p.stripeCheckoutUrl && age(p) < REUSE_FOR_MS);
  if (reusable && due > 0) return ok({ kind: "reuse", url: reusable.stripeCheckoutUrl! });

  // Any other page that could still be paid must be closed first (wrong amount, too old, or declined).
  const toClose = payableSessions(rows).map((p) => ({ paymentId: p.id, sessionId: p.stripeCheckoutSessionId! }));
  if (toClose.length > 0) return ok({ kind: "close", sessions: toClose });

  // A row that never got its page: retry with the same Stripe key (Stripe returns the same session), or retire it.
  const stuck = rows.find((p) => p.direction === "in" && p.status === "pending" && !p.stripeCheckoutSessionId);
  if (stuck) {
    if (age(stuck) < STUCK_AFTER_MS) return err("payment_starting", "Your payment page is opening. Try again in a moment.");
    if (stuck.amountCents === due && due > 0) {
      const view = await getPolicyView(tx, actor, policyId);
      return ok({ kind: "create", paymentId: stuck.id, amountCents: due, policyNumber: view?.policyNumber ?? "" });
    }
    await tx.update(payments).set({ status: "failed", failureKind: "replaced", failureReason: "Replaced: the amount due changed." }).where(eq(payments.id, stuck.id));
  }

  if (due <= 0) return err("nothing_due", "There's nothing to pay right now.");
  const [row] = await tx.insert(payments).values({ policyId, direction: "in", amountCents: due, status: "pending" }).returning({ id: payments.id });
  const view = await getPolicyView(tx, actor, policyId);
  return ok({ kind: "create", paymentId: row!.id, amountCents: due, policyNumber: view?.policyNumber ?? "" });
}

/**
 * Policyholder pays the amount due. Decisions happen under the policy lock; Stripe is called outside it.
 * Old Checkout pages that could still take money are closed first, so the customer can never pay an
 * outdated amount or pay twice.
 */
export async function startCheckout(
  db: AppDb,
  gateway: PaymentsGateway,
  actor: SessionUser,
  raw: z.input<typeof startCheckoutInput>,
  ctx: { origin: string },
): Promise<Result<{ url: string }>> {
  if (actor.role !== "owner") return err("forbidden", "Only the policyholder can pay.");
  const parsed = startCheckoutInput.safeParse(raw);
  if (!parsed.success) return err("invalid_input", "Something's wrong with this request.");
  const input = parsed.data;
  if (!(await getPolicyView(db, actor, input.policyId))) return err("policy_not_found", "That policy doesn't exist.");

  for (let round = 0; round < 3; round++) {
    const decision = await withLockedPolicy<Decision>(
      db,
      actor,
      { policyId: input.policyId, idempotencyKey: crypto.randomUUID(), action: "start_checkout" },
      (tx, snapshot) => decide(tx, actor, snapshot.id, snapshot.entries.reduce((s, e) => s + e.amountCents, 0)),
    );
    if (!decision.ok) return decision;
    const d = decision.value;

    if (d.kind === "reuse") return ok({ url: d.url });

    if (d.kind === "close") {
      const closed = await closeSessions(db, gateway, d.sessions, "Replaced by a new payment page.");
      if (closed === "already_complete") {
        return err("payment_confirming", "Your earlier payment went through and is being confirmed. This page will update in a moment.");
      }
      continue; // decide again with the old pages closed
    }

    try {
      const session = await gateway.createCheckoutSession({
        amountCents: d.amountCents,
        description: `Policy ${d.policyNumber} — premium due`,
        paymentId: d.paymentId,
        policyId: input.policyId,
        successUrl: `${ctx.origin}/portal/billing/${input.policyId}?checkout=success`,
        cancelUrl: `${ctx.origin}/portal/billing/${input.policyId}?checkout=cancelled`,
        idempotencyKey: `checkout:${d.paymentId}`,
      });
      await db.update(payments).set({ stripeCheckoutSessionId: session.id, stripeCheckoutUrl: session.url }).where(eq(payments.id, d.paymentId));
      return ok({ url: session.url });
    } catch (e) {
      // The customer sees the reason, so it stays plain; the detail goes to the server log.
      console.error("Couldn't create a Stripe Checkout session", e);
      await db
        .update(payments)
        .set({ status: "failed", failureKind: "error", failureReason: "The payment page couldn't be opened. Nothing was charged." })
        .where(eq(payments.id, d.paymentId));
      return err("stripe_unavailable", "We couldn't open the payment page. Please try again.");
    }
  }
  return err("payment_starting", "Your payment page is opening. Try again in a moment.");
}

/** Closes Checkout pages in Stripe and records them as closed. Stops at a page that was already paid. */
async function closeSessions(db: AppDb, gateway: PaymentsGateway, sessions: { paymentId: string; sessionId: string }[], reason: string): Promise<"closed" | "already_complete"> {
  for (const s of sessions) {
    const result = await gateway.expireCheckoutSession(s.sessionId);
    if (result === "already_complete") return "already_complete";
    await db.update(payments).set({ checkoutClosedAt: new Date() }).where(eq(payments.id, s.paymentId));
    await db
      .update(payments)
      .set({ status: "failed", failureKind: "replaced", failureReason: reason })
      .where(and(eq(payments.id, s.paymentId), inArray(payments.status, ["pending"])));
  }
  return "closed";
}

/**
 * After a broker's change alters what's due (coverage added, removed or re-dated, or the policy cancelled), closes
 * every payment page that could still take the old amount; the customer's next "Pay" opens one at the new amount.
 * A page already paid is left to its webhook, which books the payment (and refunds it if the policy is cancelled).
 * Called by the system after the change is saved, so no actor check. `what` completes "Closed: … , so the amount due changed."
 */
export async function closeOpenCheckouts(db: AppDb, gateway: PaymentsGateway, policyId: string, what: string): Promise<void> {
  const rows = await db.select().from(payments).where(eq(payments.policyId, policyId));
  for (const p of payableSessions(rows)) {
    await closeSessions(db, gateway, [{ paymentId: p.id, sessionId: p.stripeCheckoutSessionId! }], `Closed: ${what}, so the amount due changed.`);
  }
}
