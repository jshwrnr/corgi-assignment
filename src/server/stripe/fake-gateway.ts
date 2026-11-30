// Test-only stand-in for Stripe.
import type { PaymentsGateway } from "./gateway";

let globalSeq = 0;

export function fakeGateway(opts: { refundStatus?: "pending" | "succeeded"; expireResult?: "expired" | "already_complete" | "already_expired" } = {}) {
  const sessions: Parameters<PaymentsGateway["createCheckoutSession"]>[0][] = [];
  const sessionsCreated: string[] = [];
  const expired: string[] = [];
  const refunds: Parameters<PaymentsGateway["createRefund"]>[0][] = [];
  const gateway: PaymentsGateway = {
    async createCheckoutSession(a) {
      sessions.push(a);
      const n = ++globalSeq;
      sessionsCreated.push(`cs_test_${n}`);
      return { id: `cs_test_${n}`, url: `https://checkout.stripe.test/${n}` };
    },
    async expireCheckoutSession(id) {
      expired.push(id);
      return opts.expireResult ?? "expired";
    },
    async createRefund(a) {
      refunds.push(a);
      return { id: `re_test_${++globalSeq}`, status: opts.refundStatus ?? "succeeded" };
    },
  };
  return { gateway, sessions, sessionsCreated, expired, refunds };
}
