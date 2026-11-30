import { expect, test } from "vitest";
import { planEffectiveDateCorrection } from "./correction";
import { applyDrafts, debriefPolicy, voidLine } from "./test-helpers";
import { planVoid } from "./void";

test("void after payment becomes a credit", () => {
  const r = planVoid(debriefPolicy(), { coverageLineId: "ln_cy" });
  if (!r.ok) throw new Error(r.error.code);
  expect(r.value.entries[0]).toMatchObject({ type: "void_reversal", amountCents: -109808, reversesEntryId: "e_cy" });
  expect(r.value.preview).toMatchObject({ reversedChargeCents: 109808, balanceBeforeCents: 0, balanceAfterCents: -109808 });
});

test("void after a correction reverses the correction charge", () => {
  const p0 = debriefPolicy();
  const r1 = planEffectiveDateCorrection(p0, { coverageLineId: "ln_cy", newEffectiveOn: "2026-10-25" });
  if (!r1.ok) throw new Error(r1.error.code);
  const p1 = applyDrafts(p0, r1.value.entries, "2026-11-22");
  const r = planVoid(p1, { coverageLineId: "ln_cy" });
  if (!r.ok) throw new Error(r.error.code);
  expect(r.value.entries[0].amountCents).toBe(-112110);
});

test("void guards", () => {
  expect(planVoid(debriefPolicy(), { coverageLineId: "ln_gl" })).toMatchObject({ ok: false, error: { code: "cannot_void_base" } });
  expect(planVoid(voidLine(debriefPolicy(), "ln_cy"), { coverageLineId: "ln_cy" })).toMatchObject({ ok: false, error: { code: "already_voided" } });
  expect(planVoid(debriefPolicy(), { coverageLineId: "ln_x" })).toMatchObject({ ok: false, error: { code: "line_not_found" } });
  const p = debriefPolicy();
  expect(planVoid({ ...p, status: "cancelled", cancelledOn: "2027-01-01" }, { coverageLineId: "ln_cy" })).toMatchObject({ ok: false, error: { code: "policy_cancelled" } });
});
