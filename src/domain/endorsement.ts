import { COVERAGES } from "./catalog";
import { computeLineCharge } from "./charge";
import { type CalendarDate, isWithin } from "./dates";
import type { Cents } from "./money";
import { err, ok, type Result } from "./result";
import type { CoverageCode, LedgerEntryDraft, PolicySnapshot } from "./types";

export function planEndorsement(
  policy: PolicySnapshot,
  input: { coverageLineId: string; coverageCode: CoverageCode; annualPremiumCents: Cents; effectiveOn: CalendarDate },
): Result<{ entries: LedgerEntryDraft[]; amountCents: Cents }> {
  if (policy.status === "cancelled") return err("policy_cancelled", "This policy is cancelled, so it can't be changed.");
  if (COVERAGES[input.coverageCode].kind === "base") return err("cannot_endorse_base", "General Liability is already part of every policy.");
  if (!isWithin(input.effectiveOn, policy.startOn, policy.endOn)) {
    return err("outside_term", "The effective date must fall within the policy term.");
  }
  if (policy.lines.some((l) => l.coverageCode === input.coverageCode && l.status === "active")) {
    return err("coverage_already_active", `${COVERAGES[input.coverageCode].name} is already on this policy.`);
  }
  const c = computeLineCharge({
    coverageCode: input.coverageCode,
    annualPremiumCents: input.annualPremiumCents,
    effectiveOn: input.effectiveOn,
    policyStartOn: policy.startOn,
    policyEndOn: policy.endOn,
  });
  const entry: LedgerEntryDraft = {
    type: "endorsement_charge",
    amountCents: c.amountCents,
    coverageLineId: input.coverageLineId,
    reversesEntryId: null,
    coverageEffectiveOn: input.effectiveOn,
    explanation: { label: `${COVERAGES[input.coverageCode].name} — endorsement`, ...c.explanation },
  };
  return ok({ entries: [entry], amountCents: c.amountCents });
}
