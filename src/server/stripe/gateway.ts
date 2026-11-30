import type { Cents } from "@/domain/money";

/** The few Stripe operations the app needs. Real implementation in ./stripe-gateway, fake for tests in ./fake-gateway. */
export interface PaymentsGateway {
  createCheckoutSession(args: {
    amountCents: Cents;
    description: string;
    customerEmail: string;
    paymentId: string;
    policyId: string;
    successUrl: string;
    cancelUrl: string;
    idempotencyKey: string;
  }): Promise<{ id: string; url: string }>;

  createRefund(args: {
    paymentIntentId: string;
    amountCents: Cents;
    refundPaymentId: string;
    policyId: string;
    idempotencyKey: string;
  }): Promise<{ id: string; status: "pending" | "succeeded" | "failed" | "canceled" | "requires_action" }>;
}
