import { COVERAGES } from "./catalog";
import { type CalendarDate, daysBetween, yearDaysFrom } from "./dates";
import { type Cents, formatUSD, prorate } from "./money";
import type { CoverageCode, Explanation } from "./types";

export const CHARGE_FORMULA = "round(annual × coveredDays / yearDays)";

export interface LineChargeInput {
  coverageCode: CoverageCode;
  annualPremiumCents: Cents;
  effectiveOn: CalendarDate;
  policyStartOn: CalendarDate;
  policyEndOn: CalendarDate;
}

export interface LineCharge {
  amountCents: Cents;
  coveredDays: number;
  yearDays: number;
  explanation: Omit<Explanation, "label">;
}

/** Premium for a coverage line from its effective date to policy end (spec §5.3). */
export function computeLineCharge(input: LineChargeInput): LineCharge {
  const coveredDays = daysBetween(input.effectiveOn, input.policyEndOn);
  const yearDays = yearDaysFrom(input.policyStartOn);
  const amountCents = prorate(input.annualPremiumCents, coveredDays, yearDays);
  const name = COVERAGES[input.coverageCode].name;
  return {
    amountCents,
    coveredDays,
    yearDays,
    explanation: {
      text: `${name}, ${formatUSD(input.annualPremiumCents, { trimZeroCents: true })}/yr × ${coveredDays} of ${yearDays} days = ${formatUSD(amountCents)}`,
      formula: CHARGE_FORMULA,
      inputs: {
        coverageCode: input.coverageCode,
        annualPremiumCents: input.annualPremiumCents,
        effectiveOn: input.effectiveOn,
        policyStartOn: input.policyStartOn,
        policyEndOn: input.policyEndOn,
        coveredDays,
        yearDays,
      },
    },
  };
}

/** Just the calculation, for places where the coverage name and amount are already shown: "$1,200/yr × 334 of 365 days". */
export function chargeBreakdown(explanation: Pick<Explanation, "inputs">): string {
  const { annualPremiumCents, coveredDays, yearDays } = explanation.inputs;
  return `${formatUSD(Number(annualPremiumCents), { trimZeroCents: true })}/yr × ${coveredDays} of ${yearDays} days`;
}
