import { computeBalance } from "./balance";
import { COVERAGES } from "./catalog";
import { chargeInForce, currentEffectiveOn } from "./charge-in-force";
import { type CalendarDate, daysBetween, isWithin, maxDate, yearDaysFrom } from "./dates";
import { type Cents, formatUSD, prorate } from "./money";
import { err, ok, type Result } from "./result";
import type { CoverageCode, LedgerEntryDraft, PolicySnapshot } from "./types";

export interface CancellationLinePreview {
  coverageLineId: string;
  coverageCode: CoverageCode;
  chargeInForceCents: Cents;
  unearnedDays: number;
  creditCents: Cents;
}

export interface CancellationPreview {
  lines: CancellationLinePreview[];
  totalCreditCents: Cents;
  balanceBeforeCents: Cents;
  balanceAfterCents: Cents;
  refundDueCents: Cents;
  amountDueCents: Cents;
}

/** Spec §5.8: pro-rata credit of the unearned part of every active line's charge in force. */
export function planCancellation(
  policy: PolicySnapshot,
  input: { cancelOn: CalendarDate },
): Result<{ entries: LedgerEntryDraft[]; preview: CancellationPreview }> {
  if (policy.status === "cancelled") return err("policy_cancelled", "This policy is already cancelled.");
  if (!isWithin(input.cancelOn, policy.startOn, policy.endOn)) {
    return err("outside_term", "The cancellation date must fall within the policy term.");
  }
  const yearDays = yearDaysFrom(policy.startOn);
  const entries: LedgerEntryDraft[] = [];
  const lines: CancellationLinePreview[] = [];

  for (const line of policy.lines) {
    if (line.status !== "active") continue;
    const charge = chargeInForce(policy, line.id);
    const effectiveOn = currentEffectiveOn(policy, line.id);
    if (!charge || !effectiveOn) continue;
    const unearnedDays = daysBetween(maxDate(input.cancelOn, effectiveOn), policy.endOn);
    const creditCents = prorate(line.annualPremiumCents, unearnedDays, yearDays);
    const name = COVERAGES[line.coverageCode].name;
    lines.push({ coverageLineId: line.id, coverageCode: line.coverageCode, chargeInForceCents: charge.amountCents, unearnedDays, creditCents });
    entries.push({
      type: "cancellation_credit",
      amountCents: -creditCents,
      coverageLineId: line.id,
      reversesEntryId: null,
      coverageEffectiveOn: null,
      explanation: {
        label: `${name} — unearned premium returned`,
        text: `Unearned: ${formatUSD(line.annualPremiumCents, { trimZeroCents: true })}/yr × ${unearnedDays} of ${yearDays} days = ${formatUSD(creditCents)}`,
        formula: "round(annual × unearnedDays / yearDays), unearnedDays = end − max(cancelOn, effectiveOn)",
        inputs: {
          coverageCode: line.coverageCode,
          annualPremiumCents: line.annualPremiumCents,
          cancelOn: input.cancelOn,
          effectiveOn,
          policyEndOn: policy.endOn,
          unearnedDays,
          yearDays,
        },
      },
    });
  }

  const totalCreditCents = lines.reduce((s, l) => s + l.creditCents, 0);
  const before = computeBalance(policy.entries).balanceCents;
  const after = before - totalCreditCents;
  return ok({
    entries,
    preview: {
      lines,
      totalCreditCents,
      balanceBeforeCents: before,
      balanceAfterCents: after,
      refundDueCents: Math.max(0, -after),
      amountDueCents: Math.max(0, after),
    },
  });
}
