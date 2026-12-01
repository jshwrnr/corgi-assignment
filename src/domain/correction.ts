import { computeBalance } from "./balance";
import { COVERAGES } from "./catalog";
import { computeLineCharge } from "./charge";
import { chargeInForce, currentEffectiveOn } from "./charge-in-force";
import { type CalendarDate, compareDates, isWithin } from "./dates";
import type { Cents } from "./money";
import { err, ok, type Result } from "./result";
import { reversalOf } from "./reversal";
import type { LedgerEntryDraft, PolicySnapshot } from "./types";

export interface CorrectionPreview {
  oldEffectiveOn: CalendarDate;
  newEffectiveOn: CalendarDate;
  oldChargeCents: Cents;
  newChargeCents: Cents;
  netCents: Cents;
  balanceBeforeCents: Cents;
  balanceAfterCents: Cents;
}

/** Spec §5.6A: reverse the charge in force, post a recomputed charge from the new date. */
export function planEffectiveDateCorrection(
  policy: PolicySnapshot,
  input: { coverageLineId: string; newEffectiveOn: CalendarDate },
): Result<{ entries: [LedgerEntryDraft, LedgerEntryDraft]; preview: CorrectionPreview }> {
  if (policy.status === "cancelled") return err("policy_cancelled", "This policy is cancelled, so it can't be corrected.");
  const line = policy.lines.find((l) => l.id === input.coverageLineId);
  if (!line) return err("line_not_found", "That coverage isn't on this policy.");
  if (COVERAGES[line.coverageCode].kind === "base") {
    return err("cannot_correct_base", "General Liability starts with the policy. To fix a wrong start date, cancel and reissue the policy.");
  }
  if (line.status === "voided") return err("line_voided", "This coverage was removed, so its date can't be corrected.");
  const current = chargeInForce(policy, line.id);
  const oldEffectiveOn = currentEffectiveOn(policy, line.id);
  if (!current || !oldEffectiveOn) return err("line_not_found", "That coverage has no charge to correct.");
  if (!isWithin(input.newEffectiveOn, policy.startOn, policy.endOn)) {
    return err("outside_term", "The new date must fall within the policy term.");
  }
  if (compareDates(input.newEffectiveOn, oldEffectiveOn) === 0) {
    return err("same_date", "That's already the effective date.");
  }

  const c = computeLineCharge({
    coverageCode: line.coverageCode,
    annualPremiumCents: line.annualPremiumCents,
    effectiveOn: input.newEffectiveOn,
    policyStartOn: policy.startOn,
    policyEndOn: policy.endOn,
  });
  const reversal = reversalOf(current, "correction_reversal", line.coverageCode);
  const charge: LedgerEntryDraft = {
    type: "correction_charge",
    amountCents: c.amountCents,
    coverageLineId: line.id,
    reversesEntryId: null,
    coverageEffectiveOn: input.newEffectiveOn,
    explanation: { label: `${COVERAGES[line.coverageCode].name} — corrected`, ...c.explanation },
  };
  const before = computeBalance(policy.entries).balanceCents;
  const netCents = c.amountCents - current.amountCents;
  return ok({
    entries: [reversal, charge],
    preview: {
      oldEffectiveOn,
      newEffectiveOn: input.newEffectiveOn,
      oldChargeCents: current.amountCents,
      newChargeCents: c.amountCents,
      netCents,
      balanceBeforeCents: before,
      balanceAfterCents: before + netCents,
    },
  });
}
