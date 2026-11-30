import { expect, test } from "vitest";
import { chargeInForce } from "./charge-in-force";
import { planEndorsement } from "./endorsement";
import { debriefPolicy } from "./test-helpers";

test("endorsement charges from effective date to end", () => {
  const r = planEndorsement(debriefPolicy(), { coverageLineId: "ln_h", coverageCode: "hnoa", annualPremiumCents: 42000, effectiveOn: "2026-11-01" });
  if (!r.ok) throw new Error(r.error.code);
  expect(r.value.amountCents).toBe(38433); // 42000 × 334 / 365 = 38432.88
  expect(r.value.entries[0]).toMatchObject({ type: "endorsement_charge", amountCents: 38433, coverageLineId: "ln_h" });
  expect(r.value.entries[0]!.explanation.label).toBe("Hired & Non-Owned Auto — endorsement");
});

test("endorsement guards", () => {
  const p = debriefPolicy();
  const base = { coverageLineId: "n", annualPremiumCents: 42000 };
  expect(planEndorsement(p, { ...base, coverageCode: "hnoa", effectiveOn: "2027-10-01" })).toMatchObject({ ok: false, error: { code: "outside_term" } });
  expect(planEndorsement(p, { ...base, coverageCode: "hnoa", effectiveOn: "2026-09-30" })).toMatchObject({ ok: false, error: { code: "outside_term" } });
  expect(planEndorsement(p, { ...base, coverageCode: "cyber", effectiveOn: "2026-12-01" })).toMatchObject({ ok: false, error: { code: "coverage_already_active" } });
  expect(planEndorsement(p, { ...base, coverageCode: "gl", effectiveOn: "2026-12-01" })).toMatchObject({ ok: false, error: { code: "cannot_endorse_base" } });
  expect(planEndorsement({ ...p, status: "cancelled", cancelledOn: "2026-12-01" }, { ...base, coverageCode: "hnoa", effectiveOn: "2026-11-15" })).toMatchObject({ ok: false, error: { code: "policy_cancelled" } });
});

test("chargeInForce returns the unreversed charge", () => {
  expect(chargeInForce(debriefPolicy(), "ln_cy")?.id).toBe("e_cy");
  expect(chargeInForce(debriefPolicy(), "nope")).toBeNull();
});
