import { computeBalance } from "./balance";
import { COVERAGES } from "./catalog";
import { chargeInForce } from "./charge-in-force";
import type { Cents } from "./money";
import type { PolicySnapshot } from "./types";

export interface Breakdown {
  lines: { label: string; cents: Cents; detail?: string }[];
  /** Always equals the ledger balance. */
  totalCents: Cents;
}

/** "Why do I owe this?" — premium in force per coverage, then credits, payments and refunds. */
export function amountDueBreakdown(snapshot: PolicySnapshot): Breakdown {
  const lines: Breakdown["lines"] = [];
  for (const line of snapshot.lines) {
    const name = COVERAGES[line.coverageCode].name;
    if (line.status === "voided") {
      lines.push({ label: name, cents: 0, detail: "Removed — charge reversed" });
      continue;
    }
    const charge = chargeInForce(snapshot, line.id);
    lines.push({ label: name, cents: charge?.amountCents ?? 0, detail: charge?.explanation.text });
  }
  const sum = (type: string) => snapshot.entries.filter((e) => e.type === type).reduce((s, e) => s + e.amountCents, 0);
  const credits = sum("cancellation_credit");
  const payments = sum("payment");
  const refunds = sum("refund");
  if (credits) lines.push({ label: "Unearned premium returned", cents: credits, detail: "Credited when the policy was cancelled" });
  if (payments) lines.push({ label: "Payments received", cents: payments });
  if (refunds) lines.push({ label: "Refunds sent", cents: refunds });

  const totalCents = computeBalance(snapshot.entries).balanceCents;
  const listed = lines.reduce((s, l) => s + l.cents, 0);
  if (listed !== totalCents) throw new Error(`breakdown (${listed}) doesn't match the ledger (${totalCents})`);
  return { lines, totalCents };
}
