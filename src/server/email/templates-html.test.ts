import { expect, test } from "vitest";
import { dateCorrected } from "./templates";

test("multi-line paragraphs keep their line breaks in the HTML email", () => {
  const e = dateCorrected({ ctx: { businessName: "B", contactName: "C", policyNumber: "P", intendedTo: "i@t.test" }, coverageName: "Cyber add-on", sentence: "S", oldEffectiveOn: "2026-11-01", newEffectiveOn: "2026-10-25", oldChargeCents: 1, newChargeCents: 2, reason: "R", balanceAfterCents: 0 });
  expect(e.html).toContain("Before: from Nov 1, 2026 — $0.01<br>Now: from Oct 25, 2026 — $0.02");
});
