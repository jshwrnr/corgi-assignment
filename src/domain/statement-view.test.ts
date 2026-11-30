import { expect, test } from "vitest";
import { planCancellation } from "./cancellation";
import { planEffectiveDateCorrection } from "./correction";
import { buildStatementView } from "./statement-view";
import { applyDrafts, debriefPolicy } from "./test-helpers";

function corrected() {
  const p0 = debriefPolicy();
  const r1 = planEffectiveDateCorrection(p0, { coverageLineId: "ln_cy", newEffectiveOn: "2026-10-25" });
  if (!r1.ok) throw new Error(r1.error.code);
  return applyDrafts(p0, r1.value.entries, "2026-11-22", { policyEventId: "ev_1" });
}

test("a correction collapses into one group with its reason and net", () => {
  const p = corrected();
  const items = buildStatementView(p.entries, [{ id: "ev_1", type: "endorsement_corrected", reason: "Started a week earlier", effectiveOn: "2026-11-22" }]);
  expect(items.map((i) => i.kind)).toEqual(["entry", "entry", "entry", "entry", "group"]);
  const g = items.at(-1)!;
  if (g.kind !== "group") throw new Error("expected group");
  expect(g).toMatchObject({ eventId: "ev_1", eventType: "endorsement_corrected", reason: "Started a week earlier", netCents: 2302, balanceAfterCents: 2302 });
  expect(g.rows.map((r) => r.entry.type)).toEqual(["correction_reversal", "correction_charge"]);
  const original = items[2]!;
  expect(original.kind === "entry" && original.row.isReversed).toBe(true);
});

test("two corrections make two groups, each with its own reason", () => {
  const p1 = corrected();
  const r2 = planEffectiveDateCorrection(p1, { coverageLineId: "ln_cy", newEffectiveOn: "2026-11-08" });
  if (!r2.ok) throw new Error(r2.error.code);
  const p2 = applyDrafts(p1, r2.value.entries, "2026-11-23", { policyEventId: "ev_2" });
  const items = buildStatementView(p2.entries, [
    { id: "ev_1", type: "endorsement_corrected", reason: "First fix", effectiveOn: "2026-11-22" },
    { id: "ev_2", type: "endorsement_corrected", reason: "Second fix", effectiveOn: "2026-11-23" },
  ]);
  const groups = items.filter((i) => i.kind === "group");
  expect(groups.map((g) => g.kind === "group" && [g.reason, g.netCents])).toEqual([["First fix", 2302], ["Second fix", -4603]]);
});

test("cancellation credits group together", () => {
  const p = debriefPolicy();
  const c = planCancellation(p, { cancelOn: "2027-04-01" });
  if (!c.ok) throw new Error(c.error.code);
  const items = buildStatementView(applyDrafts(p, c.value.entries, "2027-04-01", { policyEventId: "ev_c" }).entries, [
    { id: "ev_c", type: "policy_cancelled", reason: "Closed", effectiveOn: "2027-04-01" },
  ]);
  const g = items.at(-1)!;
  expect(g.kind === "group" && [g.eventType, g.rows.length, g.netCents]).toEqual(["policy_cancelled", 2, -(90247 + 60164)]);
});
