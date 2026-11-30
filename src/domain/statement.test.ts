import { expect, test } from "vitest";
import { planEffectiveDateCorrection } from "./correction";
import { buildStatement } from "./statement";
import { applyDrafts, debriefPolicy } from "./test-helpers";

test("running balance, reversed flag, correction grouping", () => {
  const p0 = debriefPolicy();
  const r1 = planEffectiveDateCorrection(p0, { coverageLineId: "ln_cy", newEffectiveOn: "2026-10-25" });
  if (!r1.ok) throw new Error(r1.error.code);
  const p1 = applyDrafts(p0, r1.value.entries, "2026-11-22", { policyEventId: "ev_corr" });
  const rows = buildStatement(p1.entries);
  expect(rows.map((r) => r.runningBalanceCents)).toEqual([180000, 0, 109808, 0, -109808, 2302]);
  const original = rows.find((r) => r.entry.id === "e_cy")!;
  expect(original.isReversed).toBe(true);
  expect(original.reversedByEntryId).toBe(rows[4]!.entry.id);
  expect(rows.filter((r) => r.groupId === "ev_corr")).toHaveLength(2);
  expect(rows[0]!.groupId).toBeNull();
});

test("sorts by effective date, then created time", () => {
  const p = debriefPolicy();
  const shuffled = [...p.entries].reverse();
  expect(buildStatement(shuffled).map((r) => r.entry.id)).toEqual(["e_gl", "e_pay1", "e_cy", "e_pay2"]);
});

test("rows written in one transaction (same createdAt) keep insertion order via seq", () => {
  const p0 = debriefPolicy();
  const r1 = planEffectiveDateCorrection(p0, { coverageLineId: "ln_cy", newEffectiveOn: "2026-10-25" });
  if (!r1.ok) throw new Error(r1.error.code);
  const p1 = applyDrafts(p0, r1.value.entries, "2026-11-22");
  const sameInstant = "2026-11-22T09:00:00.000Z";
  // Postgres now() gives both rows the same timestamp; feed them in reverse to prove seq decides.
  const entries = p1.entries.map((e) => (e.effectiveOn === "2026-11-22" ? { ...e, createdAt: sameInstant } : e)).reverse();
  const rows = buildStatement(entries);
  expect(rows.slice(-2).map((r) => r.entry.type)).toEqual(["correction_reversal", "correction_charge"]);
  expect(rows.map((r) => r.runningBalanceCents)).toEqual([180000, 0, 109808, 0, -109808, 2302]);
});
