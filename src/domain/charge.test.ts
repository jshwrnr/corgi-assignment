import { expect, test } from "vitest";
import { computeLineCharge } from "./charge";
import { COVERAGES } from "./catalog";

test("cyber endorsement charge matches the debrief example", () => {
  const c = computeLineCharge({
    coverageCode: "cyber", annualPremiumCents: 120000,
    effectiveOn: "2026-11-01", policyStartOn: "2026-10-01", policyEndOn: "2027-10-01",
  });
  expect(c.amountCents).toBe(109808);
  expect(c.coveredDays).toBe(334);
  expect(c.yearDays).toBe(365);
  expect(c.explanation.text).toBe("Cyber add-on, $1,200/yr × 334 of 365 days = $1,098.08");
  expect(c.explanation.inputs).toMatchObject({
    annualPremiumCents: 120000, coveredDays: 334, yearDays: 365,
    effectiveOn: "2026-11-01", policyEndOn: "2027-10-01",
  });
});

test("6-month term charges about half", () => {
  expect(computeLineCharge({
    coverageCode: "gl", annualPremiumCents: 180000, effectiveOn: "2026-10-01",
    policyStartOn: "2026-10-01", policyEndOn: "2027-04-01",
  }).amountCents).toBe(89753);
});

test("leap-year full term charges exactly the annual premium", () => {
  expect(computeLineCharge({
    coverageCode: "gl", annualPremiumCents: 180000, effectiveOn: "2027-10-01",
    policyStartOn: "2027-10-01", policyEndOn: "2028-10-01",
  }).amountCents).toBe(180000);
});

test("1-day policy", () => {
  expect(computeLineCharge({
    coverageCode: "gl", annualPremiumCents: 180000, effectiveOn: "2026-10-01",
    policyStartOn: "2026-10-01", policyEndOn: "2026-10-02",
  }).amountCents).toBe(493);
});

test("catalog matches spec prices", () => {
  expect(COVERAGES.gl).toMatchObject({ kind: "base", annualPremiumCents: 180000, deductibleCents: 100000 });
  expect(COVERAGES.hnoa).toMatchObject({ kind: "addon", annualPremiumCents: 42000, deductibleCents: 0 });
  expect(COVERAGES.cyber).toMatchObject({ kind: "addon", annualPremiumCents: 120000, deductibleCents: 250000 });
  expect(COVERAGES.increased_limits).toMatchObject({ kind: "addon", annualPremiumCents: 60000, deductibleCents: null });
});

import { chargeBreakdown } from "./charge";

test("chargeBreakdown is the calculation without repeating the coverage name or total", () => {
  const c = computeLineCharge({ coverageCode: "cyber", annualPremiumCents: 120000, effectiveOn: "2026-11-01", policyStartOn: "2026-10-01", policyEndOn: "2027-10-01" });
  expect(chargeBreakdown(c.explanation)).toBe("$1,200/yr × 334 of 365 days");
});
