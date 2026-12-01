import { expect, test } from "vitest";
import { allocateRefund, planRefund, type RefundPlannerPayment } from "./refunds";

const pays = [
  { paymentId: "pay_1", amountCents: 180000, refundedCents: 0, succeededAt: "2026-10-01T10:00:00Z" },
  { paymentId: "pay_2", amountCents: 109808, refundedCents: 0, succeededAt: "2026-11-01T10:00:00Z" },
];

test("newest first, capped per payment", () => {
  expect(allocateRefund(150411, pays)).toEqual({ ok: true, value: [{ paymentId: "pay_2", amountCents: 109808 }, { paymentId: "pay_1", amountCents: 40603 }] });
});

test("respects prior refunds", () => {
  expect(allocateRefund(20000, [pays[0]!, { ...pays[1]!, refundedCents: 100000 }])).toEqual({
    ok: true, value: [{ paymentId: "pay_2", amountCents: 9808 }, { paymentId: "pay_1", amountCents: 10192 }],
  });
});

test("skips fully refunded payments", () => {
  expect(allocateRefund(5000, [pays[0]!, { ...pays[1]!, refundedCents: 109808 }])).toEqual({ ok: true, value: [{ paymentId: "pay_1", amountCents: 5000 }] });
});

test("refund guards", () => {
  expect(allocateRefund(0, pays)).toMatchObject({ ok: false, error: { code: "nothing_to_refund" } });
  expect(allocateRefund(289809, pays)).toMatchObject({ ok: false, error: { code: "exceeds_refundable" } });
});

const pay = (id: string, amountCents: number, at: string, intent: string | null = `pi_${id}`): RefundPlannerPayment => ({
  id, direction: "in", status: "succeeded", amountCents, stripePaymentIntentId: intent, stripeRefundId: null, refundsPaymentId: null, succeededAt: at, createdAt: at,
});
const refund = (id: string, of: string, amountCents: number, status: RefundPlannerPayment["status"], stripeRefundId: string | null): RefundPlannerPayment => ({
  id, direction: "out", status, amountCents, stripePaymentIntentId: null, stripeRefundId, refundsPaymentId: of, succeededAt: null, createdAt: "2026-11-20T10:00:00Z",
});
const oct = pay("oct", 180000, "2026-10-01T10:00:00Z");
const nov = pay("nov", 109808, "2026-11-01T10:00:00Z");

test("planRefund: a new refund goes back to Stripe payments, newest first", () => {
  expect(planRefund(150411, [oct, nov])).toEqual({
    ok: true,
    value: { kind: "new", parts: [{ sourcePaymentId: "nov", paymentIntentId: "pi_nov", amountCents: 109808 }, { sourcePaymentId: "oct", paymentIntentId: "pi_oct", amountCents: 40603 }] },
  });
});

test("planRefund: payments without a Stripe payment intent can't be refunded to", () => {
  expect(planRefund(5000, [oct, pay("cash", 9000, "2026-11-10T10:00:00Z", null)])).toMatchObject({ ok: true, value: { parts: [{ sourcePaymentId: "oct", amountCents: 5000 }] } });
});

test("planRefund: earlier refunds (pending or succeeded) reduce what a payment can take; failed ones don't", () => {
  const plan = planRefund(20000, [oct, nov, refund("r1", "nov", 100000, "succeeded", "re_1"), refund("r2", "nov", 9808, "failed", "re_2")]);
  expect(plan).toMatchObject({ ok: true, value: { parts: [{ sourcePaymentId: "nov", amountCents: 9808 }, { sourcePaymentId: "oct", amountCents: 10192 }] } });
});

test("planRefund: a refund Stripe never answered is resent as it was, whatever the credit", () => {
  expect(planRefund(0, [oct, refund("r1", "oct", 5000, "pending", null)])).toEqual({
    ok: true,
    value: { kind: "retry", parts: [{ refundPaymentId: "r1", sourcePaymentId: "oct", paymentIntentId: "pi_oct", amountCents: 5000 }] },
  });
});

test("planRefund: guards", () => {
  expect(planRefund(5000, [oct, refund("r1", "oct", 5000, "pending", "re_1")])).toMatchObject({ ok: false, error: { code: "refund_pending" } });
  expect(planRefund(0, [oct])).toMatchObject({ ok: false, error: { code: "nothing_to_refund" } });
  expect(planRefund(180001, [oct])).toMatchObject({ ok: false, error: { code: "exceeds_refundable" } });
});
