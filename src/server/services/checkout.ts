import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { payments } from "@/db/schema";
import { err, ok, type Result } from "@/domain/result";
import { idempotencyKey } from "@/lib/validation";
import type { SessionUser } from "../auth/session";
import type { AppDb } from "../db-types";
import type { PaymentsGateway } from "../stripe/gateway";
import { withLockedPolicy } from "./locked";
import { getPolicyView } from "./policy-view";

export const startCheckoutInput = z.object({ policyId: z.uuid(), idempotencyKey });

/**
 * Policyholder pays the amount due. Records a pending payment first (under the policy lock),
 * then creates the Stripe Checkout session outside the transaction, then stores its id and URL.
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

  type Claim = { kind: "existing"; url: string } | { kind: "new"; paymentId: string; amountCents: number; policyNumber: string };
  const claim = await withLockedPolicy<Claim>(db, { policyId: input.policyId, idempotencyKey: input.idempotencyKey, action: "start_checkout" }, async (tx, snapshot) => {
    const open = await tx
      .select()
      .from(payments)
      .where(and(eq(payments.policyId, snapshot.id), eq(payments.direction, "in"), inArray(payments.status, ["pending", "processing"])));
    if (open.some((p) => p.status === "processing")) return err("payment_processing", "A bank payment is still processing. You can pay again if it fails.");
    const pending = open.find((p) => p.stripeCheckoutUrl);
    if (pending?.stripeCheckoutUrl) return ok({ kind: "existing", url: pending.stripeCheckoutUrl });
    if (open.length > 0) return err("payment_starting", "Your payment page is opening. Try again in a moment.");

    const due = snapshot.entries.reduce((s, e) => s + e.amountCents, 0);
    if (due <= 0) return err("nothing_due", "There's nothing to pay right now.");
    const [row] = await tx.insert(payments).values({ policyId: snapshot.id, direction: "in", amountCents: due, status: "pending" }).returning({ id: payments.id });
    const view = await getPolicyView(tx, actor, snapshot.id);
    return ok({ kind: "new", paymentId: row!.id, amountCents: due, policyNumber: view?.policyNumber ?? "" });
  });
  if (!claim.ok) return claim;
  if (claim.value.kind === "existing") return ok({ url: claim.value.url });

  const { paymentId, amountCents, policyNumber } = claim.value;
  try {
    const session = await gateway.createCheckoutSession({
      amountCents,
      description: `Policy ${policyNumber} — premium due`,
      paymentId,
      policyId: input.policyId,
      successUrl: `${ctx.origin}/portal/billing?checkout=success`,
      cancelUrl: `${ctx.origin}/portal/billing?checkout=cancelled`,
      idempotencyKey: `checkout:${paymentId}`,
    });
    await db.update(payments).set({ stripeCheckoutSessionId: session.id, stripeCheckoutUrl: session.url }).where(eq(payments.id, paymentId));
    return ok({ url: session.url });
  } catch (e) {
    await db
      .update(payments)
      .set({ status: "failed", failureReason: `Couldn't open the payment page: ${e instanceof Error ? e.message : "unknown error"}` })
      .where(eq(payments.id, paymentId));
    return err("stripe_unavailable", "We couldn't open the payment page. Please try again.");
  }
}
