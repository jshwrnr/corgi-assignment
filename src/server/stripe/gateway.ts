import type { Cents } from "@/domain/money";

/** The few Stripe operations the app needs. Real implementation in ./stripe-gateway, fake for tests in ./fake-gateway. */
export interface PaymentsGateway {
  createCheckoutSession(args: {
    amountCents: Cents;
    description: string;
    paymentId: string;
    policyId: string;
    successUrl: string;
    cancelUrl: string;
    idempotencyKey: string;
  }): Promise<{ id: string; url: string }>;

  /** Closes a Checkout page so it can't be paid. Reports if it was already paid or already closed. */
  expireCheckoutSession(sessionId: string): Promise<"expired" | "already_complete" | "already_expired">;

  createRefund(args: {
    paymentIntentId: string;
    amountCents: Cents;
    refundPaymentId: string;
    policyId: string;
    idempotencyKey: string;
  }): Promise<{ id: string; status: "pending" | "succeeded" | "failed" | "canceled" | "requires_action" }>;
}

/** Stripe definitely refused a refund (nothing was created). Any other error leaves the outcome unknown. */
export class RefundRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RefundRejectedError";
  }
}
