// Test-only stand-in for Stripe.
import { RefundRejectedError, type PaymentsGateway } from "./gateway";

let globalSeq = 0;

export function fakeGateway(
  opts: {
    refundStatus?: "pending" | "succeeded";
    expireResult?: "expired" | "already_complete" | "already_expired";
    /** The first refund call fails: "timeout" = Stripe made the refund but the answer was lost; "rejected" = Stripe refused it. */
    refundFailsOnce?: "timeout" | "rejected";
  } = {},
) {
  const sessions: Parameters<PaymentsGateway["createCheckoutSession"]>[0][] = [];
  const sessionsCreated: string[] = [];
  const expired: string[] = [];
  const refunds: Parameters<PaymentsGateway["createRefund"]>[0][] = [];
  // Like Stripe: the same idempotency key returns the refund it already made.
  const byKey = new Map<string, string>();
  let failNext = opts.refundFailsOnce;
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
      if (failNext === "rejected") {
        failNext = undefined;
        throw new RefundRejectedError("Refund amount exceeds the charge");
      }
      let id = byKey.get(a.idempotencyKey);
      if (!id) {
        id = `re_test_${++globalSeq}`;
        byKey.set(a.idempotencyKey, id);
        refunds.push(a);
      }
      if (failNext === "timeout") {
        failNext = undefined;
        throw new Error("Request timed out");
      }
      return { id, status: opts.refundStatus ?? "succeeded" };
    },
  };
  return { gateway, sessions, sessionsCreated, expired, refunds };
}
