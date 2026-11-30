import { expect, test } from "vitest";
import { computeBalance } from "./balance";
import { planEffectiveDateCorrection } from "./correction";
import { applyDrafts, debriefPolicy, voidLine } from "./test-helpers";

test("debrief: one week earlier after payment → $23.02 due", () => {
  const r = planEffectiveDateCorrection(debriefPolicy(), { coverageLineId: "ln_cy", newEffectiveOn: "2026-10-25" });
  if (!r.ok) throw new Error(r.error.code);
  const [rev, chg] = r.value.entries;
  expect(rev).toMatchObject({ type: "correction_reversal", amountCents: -109808, reversesEntryId: "e_cy", coverageLineId: "ln_cy" });
  expect(chg).toMatchObject({ type: "correction_charge", amountCents: 112110, coverageLineId: "ln_cy", reversesEntryId: null });
  expect(r.value.preview).toMatchObject({
    oldEffectiveOn: "2026-11-01", newEffectiveOn: "2026-10-25",
    oldChargeCents: 109808, newChargeCents: 112110, netCents: 2302,
    balanceBeforeCents: 0, balanceAfterCents: 2302,
  });
  expect(chg.explanation.text).toBe("Cyber add-on, $1,200/yr × 341 of 365 days = $1,121.10");
  expect(rev.explanation.text).toBe("Reverses Cyber add-on charge of $1,098.08 (effective Nov 1, 2026)");
});

test("one week later → $23.01 credit", () => {
  const r = planEffectiveDateCorrection(debriefPolicy(), { coverageLineId: "ln_cy", newEffectiveOn: "2026-11-08" });
  if (!r.ok) throw new Error(r.error.code);
  expect(r.value.preview).toMatchObject({ newChargeCents: 107507, netCents: -2301, balanceAfterCents: -2301 });
});

test("repeated correction reverses the latest charge, not the original", () => {
  const p0 = debriefPolicy();
  const r1 = planEffectiveDateCorrection(p0, { coverageLineId: "ln_cy", newEffectiveOn: "2026-10-25" });
  if (!r1.ok) throw new Error(r1.error.code);
  const p1 = applyDrafts(p0, r1.value.entries, "2026-11-22");
  const r2 = planEffectiveDateCorrection(p1, { coverageLineId: "ln_cy", newEffectiveOn: "2026-11-08" });
  if (!r2.ok) throw new Error(r2.error.code);
  const correctionCharge = p1.entries.find((e) => e.type === "correction_charge")!;
  expect(r2.value.entries[0]).toMatchObject({ amountCents: -112110, reversesEntryId: correctionCharge.id });
  expect(r2.value.preview).toMatchObject({ oldEffectiveOn: "2026-10-25", balanceBeforeCents: 2302, balanceAfterCents: -2301 });
});

test("correcting back to the original date after a correction is allowed", () => {
  const p0 = debriefPolicy();
  const r1 = planEffectiveDateCorrection(p0, { coverageLineId: "ln_cy", newEffectiveOn: "2026-10-25" });
  if (!r1.ok) throw new Error(r1.error.code);
  const p1 = applyDrafts(p0, r1.value.entries, "2026-11-22");
  const r2 = planEffectiveDateCorrection(p1, { coverageLineId: "ln_cy", newEffectiveOn: "2026-11-01" });
  expect(r2.ok && r2.value.preview.balanceAfterCents).toBe(0);
});

test("guards", () => {
  const p = debriefPolicy();
  expect(planEffectiveDateCorrection(p, { coverageLineId: "ln_cy", newEffectiveOn: "2026-11-01" })).toMatchObject({ ok: false, error: { code: "same_date" } });
  expect(planEffectiveDateCorrection(p, { coverageLineId: "ln_cy", newEffectiveOn: "2026-09-30" })).toMatchObject({ ok: false, error: { code: "outside_term" } });
  expect(planEffectiveDateCorrection(p, { coverageLineId: "ln_cy", newEffectiveOn: "2027-10-01" })).toMatchObject({ ok: false, error: { code: "outside_term" } });
  expect(planEffectiveDateCorrection(p, { coverageLineId: "ln_x", newEffectiveOn: "2026-10-25" })).toMatchObject({ ok: false, error: { code: "line_not_found" } });
  expect(planEffectiveDateCorrection({ ...p, status: "cancelled", cancelledOn: "2027-01-01" }, { coverageLineId: "ln_cy", newEffectiveOn: "2026-10-25" })).toMatchObject({ ok: false, error: { code: "policy_cancelled" } });
  expect(planEffectiveDateCorrection(voidLine(p, "ln_cy"), { coverageLineId: "ln_cy", newEffectiveOn: "2026-10-25" })).toMatchObject({ ok: false, error: { code: "line_voided" } });
});

test("correction before payment just changes the amount due", () => {
  const r = planEffectiveDateCorrection(debriefPolicy({ paid: false }), { coverageLineId: "ln_cy", newEffectiveOn: "2026-10-25" });
  expect(r.ok && r.value.preview.balanceAfterCents).toBe(180000 + 112110);
});

test("computeBalance splits due vs credit", () => {
  expect(computeBalance(debriefPolicy().entries)).toEqual({ balanceCents: 0, amountDueCents: 0, creditCents: 0 });
  expect(computeBalance(debriefPolicy({ paid: false }).entries)).toEqual({ balanceCents: 289808, amountDueCents: 289808, creditCents: 0 });
});

test("the base General Liability line can't be date-corrected (wrong start date = cancel & reissue)", () => {
  expect(planEffectiveDateCorrection(debriefPolicy(), { coverageLineId: "ln_gl", newEffectiveOn: "2027-01-01" }))
    .toMatchObject({ ok: false, error: { code: "cannot_correct_base" } });
});

test("a charge without its effective date in the explanation is a programmer error", () => {
  const p = debriefPolicy();
  const broken = { ...p, entries: p.entries.map((e) => (e.id === "e_cy" ? { ...e, explanation: { ...e.explanation, inputs: {} } } : e)) };
  expect(() => planEffectiveDateCorrection(broken, { coverageLineId: "ln_cy", newEffectiveOn: "2026-10-25" })).toThrow();
});
