import { COVERAGES } from "./catalog";
import { computeLineCharge } from "./charge";
import { addYears, type CalendarDate, compareDates, daysBetween, yearDaysFrom } from "./dates";
import type { Cents } from "./money";
import { err, ok, type Result } from "./result";
import type { CoverageCode, LedgerEntryDraft } from "./types";

export function validateTerm(startOn: CalendarDate, endOn: CalendarDate): Result<{ termDays: number; yearDays: number }> {
  if (compareDates(endOn, startOn) <= 0) return err("end_before_start", "The end date must be after the start date.");
  if (compareDates(endOn, addYears(startOn, 1)) > 0) return err("term_too_long", "A policy can run for at most 12 months.");
  return ok({ termDays: daysBetween(startOn, endOn), yearDays: yearDaysFrom(startOn) });
}

export interface IssuanceLineInput {
  coverageLineId: string;
  coverageCode: CoverageCode;
  annualPremiumCents: Cents;
}

export function planIssuance(input: {
  startOn: CalendarDate;
  endOn: CalendarDate;
  lines: IssuanceLineInput[];
}): Result<{ entries: LedgerEntryDraft[]; totalCents: Cents }> {
  const term = validateTerm(input.startOn, input.endOn);
  if (!term.ok) return term;
  const codes = input.lines.map((l) => l.coverageCode);
  if (!codes.includes("gl")) return err("missing_base", "Every policy needs General Liability.");
  if (new Set(codes).size !== codes.length) return err("duplicate_coverage", "Each coverage can only be added once.");

  const entries: LedgerEntryDraft[] = input.lines.map((line) => {
    const c = computeLineCharge({
      coverageCode: line.coverageCode,
      annualPremiumCents: line.annualPremiumCents,
      effectiveOn: input.startOn,
      policyStartOn: input.startOn,
      policyEndOn: input.endOn,
    });
    return {
      type: "premium_charge",
      amountCents: c.amountCents,
      coverageLineId: line.coverageLineId,
      coverageEffectiveOn: input.startOn,
      reversesEntryId: null,
      explanation: { label: `${COVERAGES[line.coverageCode].name} — premium`, ...c.explanation },
    };
  });
  return ok({ entries, totalCents: entries.reduce((s, e) => s + e.amountCents, 0) });
}
