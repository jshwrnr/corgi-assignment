import { expect, test } from "vitest";
import { allocateRefund } from "./refunds";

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
