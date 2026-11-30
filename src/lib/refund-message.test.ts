import { expect, test } from "vitest";
import { refundToast } from "./refund-message";

test("I5: refund toasts say what actually happened", () => {
  expect(refundToast({ ok: true, value: { refundedCents: 2301, parts: [{ status: "succeeded", amountCents: 2301 }] } })).toEqual({ kind: "success", text: "Refund of $23.01 sent through Stripe." });
  expect(refundToast({ ok: true, value: { refundedCents: 2301, parts: [{ status: "pending", amountCents: 2301 }] } })).toEqual({ kind: "success", text: "Refund of $23.01 sent to Stripe. It'll show as refunded once Stripe confirms." });
  expect(refundToast({ ok: true, value: { refundedCents: 0, parts: [{ status: "failed", amountCents: 2301 }] } })).toEqual({ kind: "warning", text: "The refund didn't go through. Use \"Refund credit\" on the policy to try again." });
  expect(refundToast({ ok: true, value: { refundedCents: 1000, parts: [{ status: "succeeded", amountCents: 1000 }, { status: "failed", amountCents: 1301 }] } })).toEqual({ kind: "warning", text: "Only $10.00 of the refund went through. Use \"Refund credit\" on the policy to send the rest." });
  expect(refundToast({ ok: false, error: { code: "refund_pending", message: "A refund is already on its way." } })).toEqual({ kind: "warning", text: "The refund wasn't sent: A refund is already on its way. Use \"Refund credit\" on the policy." });
});
