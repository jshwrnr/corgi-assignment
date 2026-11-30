import { COVERAGES } from "./catalog";
import type { CorrectionPreview } from "./correction";
import { compareDates, daysBetween, formatDate } from "./dates";
import { formatUSD } from "./money";
import type { CoverageCode } from "./types";

/**
 * The sentence a policyholder sees about an effective-date correction.
 * It describes the change *and* where it leaves their balance, so "credit" only appears when they really have one.
 */
export function describeCorrectionForCustomer(p: CorrectionPreview, coverageName: string): string {
  const lead = `We corrected the start date of your ${coverageName} from ${formatDate(p.oldEffectiveOn)} to ${formatDate(p.newEffectiveOn)}.`;
  if (p.netCents === 0) return `${lead} Your balance doesn't change.`;

  const days = Math.abs(daysBetween(p.oldEffectiveOn, p.newEffectiveOn));
  const because = `Because it started ${days} ${days === 1 ? "day" : "days"} ${compareDates(p.newEffectiveOn, p.oldEffectiveOn) < 0 ? "earlier" : "later"}`;
  const net = formatUSD(Math.abs(p.netCents));
  const before = p.balanceBeforeCents;
  const after = p.balanceAfterCents;

  if (p.netCents > 0) {
    if (before >= 0) return `${lead} ${because}, you owe ${net} more.`;
    if (after > 0) return `${lead} ${because}, it costs ${net} more. Your ${formatUSD(-before)} credit covers part of that, so ${formatUSD(after)} is due.`;
    if (after === 0) return `${lead} ${because}, it costs ${net} more, which your credit covers exactly.`;
    return `${lead} ${because}, it costs ${net} more. Your credit covers it, and ${formatUSD(-after)} of credit remains.`;
  }

  if (after >= 0) return `${lead} ${because}, you owe ${net} less.`;
  if (before > 0) return `${lead} ${because}, you owe ${net} less, which leaves you a ${formatUSD(-after)} credit.`;
  if (before === 0) return `${lead} ${because}, you have a ${net} credit.`;
  return `${lead} ${because}, your credit grows by ${net} to ${formatUSD(-after)}.`;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) => (typeof v === "number" ? v : 0);
const coverageName = (v: unknown) => (typeof v === "string" && v in COVERAGES ? COVERAGES[v as CoverageCode].name : "coverage");

/** A plain-English sentence for the policyholder about something that happened to their policy. */
export function describeEventForCustomer(event: { type: string; before: unknown; after: unknown }): string {
  const before = obj(event.before);
  const after = obj(event.after);
  switch (event.type) {
    case "policy_issued":
      return `Your policy started ${formatDate(str(after.startOn))} and runs to ${formatDate(str(after.endOn))}. The premium is ${formatUSD(num(after.totalCents))}.`;
    case "endorsement_added":
      return `We added ${coverageName(after.coverageCode)} to your policy from ${formatDate(str(after.effectiveOn))}. It costs ${formatUSD(num(after.chargeCents))} for the rest of the term.`;
    case "endorsement_voided":
      return `We removed ${coverageName(before.coverageCode)}, which was added by mistake. Its ${formatUSD(num(before.chargeCents))} charge was reversed.`;
    case "policy_cancelled":
      return `Your policy was cancelled from ${formatDate(str(after.cancelOn))}. ${formatUSD(num(after.totalCreditCents))} of unearned premium was credited back.`;
    case "endorsement_corrected":
      return describeCorrectionForCustomer(
        {
          oldEffectiveOn: str(before.effectiveOn),
          newEffectiveOn: str(after.effectiveOn),
          oldChargeCents: num(before.chargeCents),
          newChargeCents: num(after.chargeCents),
          netCents: num(after.netCents),
          // Older events (before balances were stored) read as if the balance was zero.
          balanceBeforeCents: num(before.balanceCents),
          balanceAfterCents: typeof after.balanceCents === "number" ? after.balanceCents : num(after.netCents),
        },
        coverageName(after.coverageCode),
      );
    default:
      return "Your policy was updated.";
  }
}
