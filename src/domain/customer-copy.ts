import type { CorrectionPreview } from "./correction";
import { compareDates, daysBetween, formatDate } from "./dates";
import { formatUSD } from "./money";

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
