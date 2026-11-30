import { expect, test } from "vitest";
import { describeCorrectionForCustomer } from "./customer-copy";

const base = { oldEffectiveOn: "2026-11-01", oldChargeCents: 109808, balanceBeforeCents: 0 };

test("earlier date → owes more", () => {
  expect(describeCorrectionForCustomer({ ...base, newEffectiveOn: "2026-10-25", newChargeCents: 112110, netCents: 2302, balanceAfterCents: 2302 }, "Cyber add-on")).toBe(
    "We corrected the start date of your Cyber add-on from Nov 1, 2026 to Oct 25, 2026. Because it started 7 days earlier, you owe $23.02 more.",
  );
});

test("later date → credit", () => {
  expect(describeCorrectionForCustomer({ ...base, newEffectiveOn: "2026-11-08", newChargeCents: 107507, netCents: -2301, balanceAfterCents: -2301 }, "Cyber add-on")).toBe(
    "We corrected the start date of your Cyber add-on from Nov 1, 2026 to Nov 8, 2026. Because it started 7 days later, you have a $23.01 credit.",
  );
});

test("no money change, and singular day", () => {
  expect(describeCorrectionForCustomer({ ...base, newEffectiveOn: "2026-11-02", newChargeCents: 109808, netCents: 0, balanceAfterCents: 0 }, "Cyber add-on")).toBe(
    "We corrected the start date of your Cyber add-on from Nov 1, 2026 to Nov 2, 2026. Your balance doesn't change.",
  );
  expect(describeCorrectionForCustomer({ ...base, newEffectiveOn: "2026-10-31", newChargeCents: 110137, netCents: 329, balanceAfterCents: 329 }, "Cyber add-on")).toBe(
    "We corrected the start date of your Cyber add-on from Nov 1, 2026 to Oct 31, 2026. Because it started 1 day earlier, you owe $3.29 more.",
  );
});

test("later date while the customer still owes → owes less, not a credit", () => {
  expect(describeCorrectionForCustomer({ oldEffectiveOn: "2026-10-25", oldChargeCents: 112110, newEffectiveOn: "2026-11-08", newChargeCents: 107507, netCents: -4603, balanceBeforeCents: 292110, balanceAfterCents: 287507 }, "Cyber add-on")).toBe(
    "We corrected the start date of your Cyber add-on from Oct 25, 2026 to Nov 8, 2026. Because it started 14 days later, you owe $46.03 less.",
  );
});

test("later date that turns an amount due into a credit", () => {
  expect(describeCorrectionForCustomer({ oldEffectiveOn: "2026-10-25", oldChargeCents: 112110, newEffectiveOn: "2026-11-08", newChargeCents: 107507, netCents: -4603, balanceBeforeCents: 2302, balanceAfterCents: -2301 }, "Cyber add-on")).toBe(
    "We corrected the start date of your Cyber add-on from Oct 25, 2026 to Nov 8, 2026. Because it started 14 days later, you owe $46.03 less, which leaves you a $23.01 credit.",
  );
});

test("earlier date when the customer has a credit → the credit covers part of it", () => {
  expect(describeCorrectionForCustomer({ oldEffectiveOn: "2026-11-08", oldChargeCents: 107507, newEffectiveOn: "2026-10-25", newChargeCents: 112110, netCents: 4603, balanceBeforeCents: -2301, balanceAfterCents: 2302 }, "Cyber add-on")).toBe(
    "We corrected the start date of your Cyber add-on from Nov 8, 2026 to Oct 25, 2026. Because it started 14 days earlier, it costs $46.03 more. Your $23.01 credit covers part of that, so $23.02 is due.",
  );
});

import { describeEventForCustomer } from "./customer-copy";

test("event sentences for the customer", () => {
  expect(describeEventForCustomer({ type: "endorsement_added", before: null, after: { coverageCode: "cyber", effectiveOn: "2026-11-01", chargeCents: 109808 } })).toBe(
    "We added Cyber add-on to your policy from Nov 1, 2026. It costs $1,098.08 for the rest of the term.",
  );
  expect(describeEventForCustomer({ type: "endorsement_voided", before: { coverageCode: "cyber", chargeCents: 112110 }, after: {} })).toBe(
    "We removed Cyber add-on, which was added by mistake. Its $1,121.10 charge was reversed.",
  );
  expect(describeEventForCustomer({ type: "policy_cancelled", before: {}, after: { cancelOn: "2027-04-01", totalCreditCents: 150411, balanceCents: 141699 } })).toBe(
    "Your policy was cancelled from Apr 1, 2027. $1,504.11 of unearned premium came off your bill, so $1,416.99 is still due for the time you were covered.",
  );
  expect(describeEventForCustomer({ type: "policy_cancelled", before: {}, after: { cancelOn: "2027-04-01", totalCreditCents: 150411, balanceCents: -150411 } })).toBe(
    "Your policy was cancelled from Apr 1, 2027. $1,504.11 of unearned premium was credited back, and that credit is being refunded to you.",
  );
  expect(describeEventForCustomer({ type: "policy_cancelled", before: {}, after: { cancelOn: "2027-04-01", totalCreditCents: 150411, balanceCents: 0 } })).toBe(
    "Your policy was cancelled from Apr 1, 2027. $1,504.11 of unearned premium was credited back, which settles your account.",
  );
  expect(describeEventForCustomer({
    type: "endorsement_corrected",
    before: { coverageCode: "cyber", effectiveOn: "2026-11-01", chargeCents: 109808, balanceCents: 0 },
    after: { coverageCode: "cyber", effectiveOn: "2026-10-25", chargeCents: 112110, netCents: 2302, balanceCents: 2302 },
  })).toBe("We corrected the start date of your Cyber add-on from Nov 1, 2026 to Oct 25, 2026. Because it started 7 days earlier, this added $23.02 to your balance.");
  expect(describeEventForCustomer({
    type: "endorsement_corrected",
    before: { coverageCode: "cyber", effectiveOn: "2026-10-25", chargeCents: 112110 },
    after: { coverageCode: "cyber", effectiveOn: "2026-11-08", chargeCents: 107507, netCents: -4603 },
  })).toBe("We corrected the start date of your Cyber add-on from Oct 25, 2026 to Nov 8, 2026. Because it started 14 days later, this took $46.03 off your balance.");
  expect(describeEventForCustomer({ type: "policy_issued", before: null, after: { startOn: "2026-10-01", endOn: "2027-10-01", totalCents: 180000 } })).toBe(
    "Your policy started Oct 1, 2026 and runs to Oct 1, 2027. The premium is $1,800.00.",
  );
});

import { creditNote } from "./customer-copy";

test("credit explanation depends on whether the policy is still active", () => {
  expect(creditNote("active")).toBe("You paid more than you owe. This credit goes toward future charges, or your broker can refund it to you.");
  expect(creditNote("cancelled")).toBe("Your policy is cancelled, so this credit is being refunded to you.");
});

test("event sentences never crash on a missing field", () => {
  expect(() => describeEventForCustomer({ type: "endorsement_added", before: null, after: { coverageCode: "cyber" } })).not.toThrow();
  expect(describeEventForCustomer({ type: "policy_cancelled", before: {}, after: {} })).toContain("—");
});
