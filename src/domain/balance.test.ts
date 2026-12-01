import { expect, test } from "vitest";
import { summarizeLedger } from "./balance";
import type { LedgerEntry } from "./types";

const e = (type: LedgerEntry["type"], amountCents: number) => ({ type, amountCents });

test("the debrief after the correction: charged − paid = due", () => {
  const entries = [
    e("premium_charge", 180000),
    e("payment", -180000),
    e("endorsement_charge", 109808),
    e("payment", -109808),
    e("correction_reversal", -109808),
    e("correction_charge", 112110),
  ];
  expect(summarizeLedger(entries)).toEqual({ chargedCents: 292110, paidCents: 289808, balanceCents: 2302, amountDueCents: 2302, creditCents: 0 });
});

test("a refund reduces what was paid; a credit shows when paid exceeds charged", () => {
  const entries = [e("premium_charge", 180000), e("payment", -180000), e("cancellation_credit", -40000), e("refund", 30000)];
  expect(summarizeLedger(entries)).toEqual({ chargedCents: 140000, paidCents: 150000, balanceCents: -10000, amountDueCents: 0, creditCents: 10000 });
});
