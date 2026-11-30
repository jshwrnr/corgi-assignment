import Stripe from "stripe";
import { getEnv } from "@/env";
import type { PaymentsGateway } from "./gateway";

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
        success_url: a.successUrl,
        cancel_url: a.cancelUrl,
      },
      { idempotencyKey: a.idempotencyKey },
    );
    if (!session.url) throw new Error("Stripe returned a Checkout session without a URL");
    return { id: session.id, url: session.url };
  },

  async createRefund(a) {
    const refund = await stripe().refunds.create(
      { payment_intent: a.paymentIntentId, amount: a.amountCents, metadata: { refundPaymentId: a.refundPaymentId, policyId: a.policyId } },
      { idempotencyKey: a.idempotencyKey },
    );
    return { id: refund.id, status: (refund.status ?? "pending") as Awaited<ReturnType<PaymentsGateway["createRefund"]>>["status"] };
  },
};
