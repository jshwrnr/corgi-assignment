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
