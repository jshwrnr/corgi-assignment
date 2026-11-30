import { expect, test } from "vitest";
import { computeBalance } from "./balance";
import { amountDueBreakdown } from "./breakdown";
import { planEffectiveDateCorrection } from "./correction";
import { applyDrafts, debriefPolicy, voidLine } from "./test-helpers";
import { planVoid } from "./void";

test("unpaid corrected policy: one line per coverage at its charge in force", () => {
  const p0 = debriefPolicy({ paid: false });
  const r = planEffectiveDateCorrection(p0, { coverageLineId: "ln_cy", newEffectiveOn: "2026-10-25" });
  if (!r.ok) throw new Error(r.error.code);
  const p = applyDrafts(p0, r.value.entries, "2026-11-22");
  const b = amountDueBreakdown(p);
  expect(b.lines.map((l) => [l.label, l.cents])).toEqual([["General Liability", 180000], ["Cyber add-on", 112110]]);
  expect(b.totalCents).toBe(292110);
  expect(b.totalCents).toBe(computeBalance(p.entries).balanceCents);
});

test("paid policy shows payments and a zero total", () => {
  const b = amountDueBreakdown(debriefPolicy());
  expect(b.lines.map((l) => [l.label, l.cents])).toEqual([["General Liability", 180000], ["Cyber add-on", 109808], ["Payments received", -289808]]);
  expect(b.totalCents).toBe(0);
});

test("a removed coverage shows at zero and the total still matches the ledger", () => {
  const p0 = debriefPolicy();
  const v = planVoid(p0, { coverageLineId: "ln_cy" });
  if (!v.ok) throw new Error(v.error.code);
  const p = voidLine(applyDrafts(p0, v.value.entries, "2026-11-22"), "ln_cy");
  const b = amountDueBreakdown(p);
  expect(b.lines.find((l) => l.label === "Cyber add-on")).toMatchObject({ cents: 0, detail: "Removed — charge reversed" });
  expect(b.totalCents).toBe(-109808);
  expect(b.totalCents).toBe(computeBalance(p.entries).balanceCents);
});
