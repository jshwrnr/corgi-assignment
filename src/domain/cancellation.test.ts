import { expect, test } from "vitest";
import { planCancellation } from "./cancellation";
import { planEffectiveDateCorrection } from "./correction";
import { addPayment, applyDrafts, debriefPolicy, voidLine } from "./test-helpers";

test("cancel after endorsement + correction, fully paid → pro-rata refund", () => {
  const p0 = debriefPolicy();
  const r1 = planEffectiveDateCorrection(p0, { coverageLineId: "ln_cy", newEffectiveOn: "2026-10-25" });
  if (!r1.ok) throw new Error(r1.error.code);
  const p = addPayment(applyDrafts(p0, r1.value.entries, "2026-11-22"), 2302, "pay_3", "2026-11-23");
  const r = planCancellation(p, { cancelOn: "2027-04-01" });
  if (!r.ok) throw new Error(r.error.code);
  expect(r.value.preview.lines.map((l) => [l.coverageCode, l.unearnedDays, l.creditCents])).toEqual([["gl", 183, 90247], ["cyber", 183, 60164]]);
  expect(r.value.preview).toMatchObject({ totalCreditCents: 150411, balanceBeforeCents: 0, balanceAfterCents: -150411, refundDueCents: 150411, amountDueCents: 0 });
  expect(r.value.entries.map((e) => [e.type, e.amountCents])).toEqual([["cancellation_credit", -90247], ["cancellation_credit", -60164]]);
  expect(r.value.entries[0]!.explanation.text).toBe("Unearned General Liability: $1,800/yr × 183 of 365 days = $902.47");
});

test("cancel before the endorsement starts credits its full charge", () => {
  const r = planCancellation(debriefPolicy(), { cancelOn: "2026-10-15" });
  if (!r.ok) throw new Error(r.error.code);
  expect(r.value.preview.lines.map((l) => l.creditCents)).toEqual([173096, 109808]);
});

test("cancel on the start date credits everything", () => {
  const r = planCancellation(debriefPolicy(), { cancelOn: "2026-10-01" });
  if (!r.ok) throw new Error(r.error.code);
  expect(r.value.preview).toMatchObject({ totalCreditCents: 289808, refundDueCents: 289808 });
});

test("cancel with unpaid premium leaves earned premium due", () => {
  const p = debriefPolicy({ paid: false });
  const glOnly = { ...p, lines: p.lines.filter((l) => l.id === "ln_gl"), entries: p.entries.filter((e) => e.coverageLineId === "ln_gl") };
  const r = planCancellation(glOnly, { cancelOn: "2027-04-01" });
  if (!r.ok) throw new Error(r.error.code);
  expect(r.value.preview).toMatchObject({ balanceAfterCents: 89753, amountDueCents: 89753, refundDueCents: 0 });
});

test("cancellation guards and voided lines", () => {
  const p = debriefPolicy();
  expect(planCancellation(p, { cancelOn: "2027-10-01" })).toMatchObject({ ok: false, error: { code: "outside_term" } });
  expect(planCancellation(p, { cancelOn: "2026-09-30" })).toMatchObject({ ok: false, error: { code: "outside_term" } });
  expect(planCancellation({ ...p, status: "cancelled", cancelledOn: "2027-01-01" }, { cancelOn: "2027-02-01" })).toMatchObject({ ok: false, error: { code: "policy_cancelled" } });
  const r = planCancellation(voidLine(p, "ln_cy"), { cancelOn: "2027-04-01" });
  if (!r.ok) throw new Error(r.error.code);
  expect(r.value.preview.lines.map((l) => l.coverageCode)).toEqual(["gl"]);
});
