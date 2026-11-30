// Test-only stand-in for Stripe.
import type { PaymentsGateway } from "./gateway";

export function fakeGateway(opts: { refundStatus?: "pending" | "succeeded" } = {}) {
  const sessions: Parameters<PaymentsGateway["createCheckoutSession"]>[0][] = [];
  const refunds: Parameters<PaymentsGateway["createRefund"]>[0][] = [];
  const gateway: PaymentsGateway = {
    async createCheckoutSession(a) {
      sessions.push(a);
      return { id: `cs_test_${sessions.length}`, url: `https://checkout.stripe.test/${sessions.length}` };
    },
    async createRefund(a) {
      refunds.push(a);
      return { id: `re_test_${refunds.length}`, status: opts.refundStatus ?? "succeeded" };
    },
  };
  return { gateway, sessions, refunds };
}
