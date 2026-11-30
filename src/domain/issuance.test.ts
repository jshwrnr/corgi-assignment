import { expect, test } from "vitest";
import { planIssuance, validateTerm } from "./issuance";

test("issues GL + cyber as premium charges", () => {
  const r = planIssuance({ startOn: "2026-10-01", endOn: "2027-10-01", lines: [
    { coverageLineId: "ln_gl", coverageCode: "gl", annualPremiumCents: 180000 },
    { coverageLineId: "ln_cy", coverageCode: "cyber", annualPremiumCents: 120000 },
  ] });
  if (!r.ok) throw new Error(r.error.code);
  expect(r.value.entries.map((e) => [e.type, e.amountCents, e.coverageLineId])).toEqual([
    ["premium_charge", 180000, "ln_gl"], ["premium_charge", 120000, "ln_cy"],
  ]);
  expect(r.value.totalCents).toBe(300000);
  expect(r.value.entries[0]!.explanation.label).toBe("General Liability — premium");
});

test("term validation", () => {
  expect(validateTerm("2026-10-01", "2026-10-01")).toMatchObject({ ok: false, error: { code: "end_before_start" } });
  expect(validateTerm("2026-10-01", "2027-10-02")).toMatchObject({ ok: false, error: { code: "term_too_long" } });
  expect(validateTerm("2026-10-01", "2026-10-02")).toMatchObject({ ok: true, value: { termDays: 1, yearDays: 365 } });
});

test("issuance requires base GL and no duplicates", () => {
  expect(planIssuance({ startOn: "2026-10-01", endOn: "2027-10-01",
    lines: [{ coverageLineId: "x", coverageCode: "cyber", annualPremiumCents: 120000 }] }))
    .toMatchObject({ ok: false, error: { code: "missing_base" } });
  expect(planIssuance({ startOn: "2026-10-01", endOn: "2027-10-01", lines: [
    { coverageLineId: "a", coverageCode: "gl", annualPremiumCents: 180000 },
    { coverageLineId: "b", coverageCode: "gl", annualPremiumCents: 180000 },
  ] })).toMatchObject({ ok: false, error: { code: "duplicate_coverage" } });
});
