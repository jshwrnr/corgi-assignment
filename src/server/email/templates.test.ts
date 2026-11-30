import { expect, test } from "vitest";
import { dateCorrected, endorsementAdded, paymentReceived, policyCancelled, policyIssued, refundSent, endorsementRemoved } from "./templates";

const ctx = { businessName: "Brightside Coffee Co.", contactName: "Ava Chen", policyNumber: "PL-2026-09934", intendedTo: "ava@brightside.test" };

test("policy issued lists each coverage with its calculation and the total", () => {
  const e = policyIssued({ ctx, startOn: "2026-10-01", endOn: "2027-10-01", lines: [{ name: "General Liability", cents: 180000, calc: "General Liability, $1,800/yr × 365 of 365 days = $1,800.00" }], totalCents: 180000 });
  expect(e.subject).toBe("Your policy PL-2026-09934 is active");
  expect(e.text).toContain("Hi Ava Chen,");
  expect(e.text).toContain("Oct 1, 2026 → Oct 1, 2027");
  expect(e.text).toContain("General Liability, $1,800/yr × 365 of 365 days = $1,800.00");
  expect(e.text).toContain("Total due: $1,800.00");
  expect(e.text).toContain("meant for ava@brightside.test");
  expect(e.html).toContain("<strong>$1,800.00</strong>");
});

test("correction notice shows old vs new, the sentence, the reason and what's due", () => {
  const e = dateCorrected({
    ctx, coverageName: "Cyber add-on", sentence: "We corrected the start date of your Cyber add-on from Nov 1, 2026 to Oct 25, 2026. Because it started 7 days earlier, you owe $23.02 more.",
    oldEffectiveOn: "2026-11-01", newEffectiveOn: "2026-10-25", oldChargeCents: 109808, newChargeCents: 112110, reason: "Signed contract shows Oct 25", balanceAfterCents: 2302,
  });
  expect(e.subject).toBe("We corrected your Cyber add-on start date");
  expect(e.text).toContain("Before: from Nov 1, 2026 — $1,098.08");
  expect(e.text).toContain("Now: from Oct 25, 2026 — $1,121.10");
  expect(e.text).toContain("you owe $23.02 more");
  expect(e.text).toContain("Reason: Signed contract shows Oct 25");
  expect(e.text).toContain("Amount due now: $23.02");
});

test("other notices", () => {
  expect(endorsementAdded({ ctx, coverageName: "Cyber add-on", effectiveOn: "2026-11-01", chargeCents: 109808, calc: "Cyber add-on, $1,200/yr × 334 of 365 days = $1,098.08", balanceAfterCents: 109808 }).text).toContain("Amount due now: $1,098.08");
  expect(endorsementRemoved({ ctx, coverageName: "Cyber add-on", reversedCents: 112110, reason: "Added by mistake", balanceAfterCents: -112110 }).text).toContain("You now have a $1,121.10 credit.");
  expect(paymentReceived({ ctx, amountCents: 292110, method: "card", reference: "pi_123", balanceAfterCents: 0 }).subject).toBe("Payment received: $2,921.10");
  expect(paymentReceived({ ctx, amountCents: 292110, method: "card", reference: "pi_123", balanceAfterCents: 0 }).text).toContain("You're all paid up.");
  expect(refundSent({ ctx, amountCents: 4603, reference: "re_1" }).subject).toBe("Refund on its way: $46.03");
  const c = policyCancelled({ ctx, cancelOn: "2027-04-01", sentence: "Your policy was cancelled from Apr 1, 2027. $1,504.11 of unearned premium was credited back, and that credit is being refunded to you.", totalCreditCents: 150411 });
  expect(c.subject).toBe("Your policy PL-2026-09934 was cancelled");
  expect(c.text).toContain("$1,504.11 of unearned premium");
});
