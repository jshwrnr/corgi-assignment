// Test-only stand-in for Stripe.
import type { PaymentsGateway } from "./gateway";

let globalSeq = 0;

export function fakeGateway(opts: { refundStatus?: "pending" | "succeeded" } = {}) {
  const sessions: Parameters<PaymentsGateway["createCheckoutSession"]>[0][] = [];
  const refunds: Parameters<PaymentsGateway["createRefund"]>[0][] = [];
  const gateway: PaymentsGateway = {
    async createCheckoutSession(a) {
      sessions.push(a);
      const n = ++globalSeq;
      return { id: `cs_test_${n}`, url: `https://checkout.stripe.test/${n}` };
    },
    async createRefund(a) {
      refunds.push(a);
      return { id: `re_test_${++globalSeq}`, status: opts.refundStatus ?? "succeeded" };
    },
  };
  return { gateway, sessions, refunds };
}
