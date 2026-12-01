import Stripe from "stripe";
import { getEnv } from "@/env";
import { type PaymentsGateway, RefundRejectedError } from "./gateway";

let client: Stripe | undefined;

/** Stripe SDK client, created on first use (the build has no secrets). */
export function stripe(): Stripe {
  const key = getEnv().STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  if (!key.startsWith("sk_test_")) throw new Error("Refusing to run with a live Stripe key: this app only uses test mode");
  client ??= new Stripe(key);
  return client;
}

export const stripeGateway: PaymentsGateway = {
  async createCheckoutSession(a) {
    const session = await stripe().checkout.sessions.create(
      {
        mode: "payment",
        // Card and US bank account (ACH) so pending/processing can be demonstrated.
        allowed_payment_method_types: ["card", "us_bank_account"],
        // Always charge in USD (the brief's currency); don't convert to the visitor's local currency.
        adaptive_pricing: { enabled: false },
        client_reference_id: a.paymentId,
        line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: a.amountCents, product_data: { name: a.description } } }],
        metadata: { paymentId: a.paymentId, policyId: a.policyId },
        payment_intent_data: { metadata: { paymentId: a.paymentId, policyId: a.policyId } },
        // Short-lived so an abandoned page can't be paid much later at an outdated amount.
        expires_at: Math.floor(Date.now() / 1000) + 60 * 60,
        success_url: a.successUrl,
        cancel_url: a.cancelUrl,
      },
      { idempotencyKey: a.idempotencyKey },
    );
    if (!session.url) throw new Error("Stripe returned a Checkout session without a URL");
    return { id: session.id, url: session.url };
  },

  async expireCheckoutSession(sessionId) {
    try {
      await stripe().checkout.sessions.expire(sessionId);
      return "expired";
    } catch (e) {
      const session = await stripe().checkout.sessions.retrieve(sessionId);
      if (session.status === "complete") return "already_complete";
      if (session.status === "expired") return "already_expired";
      throw e;
    }
  },

  async createRefund(a) {
    let client: Stripe;
    try {
      client = stripe();
    } catch (e) {
      // Not configured: nothing was sent to Stripe.
      throw new RefundRejectedError(e instanceof Error ? e.message : "Stripe isn't configured");
    }
    try {
      const refund = await client.refunds.create(
        { payment_intent: a.paymentIntentId, amount: a.amountCents, metadata: { refundPaymentId: a.refundPaymentId, policyId: a.policyId } },
        { idempotencyKey: a.idempotencyKey },
      );
      return { id: refund.id, status: (refund.status ?? "pending") as Awaited<ReturnType<PaymentsGateway["createRefund"]>>["status"] };
    } catch (e) {
      // Stripe answered "no": nothing was created. Network and server errors are left as unknown (rethrown).
      if (e instanceof Stripe.errors.StripeInvalidRequestError || e instanceof Stripe.errors.StripeCardError || e instanceof Stripe.errors.StripeAuthenticationError || e instanceof Stripe.errors.StripePermissionError) {
        throw new RefundRejectedError(e.message);
      }
      throw e;
    }
  },
};
