import type { CorrectionPreview } from "./correction";
import { compareDates, daysBetween, formatDate } from "./dates";
import { formatUSD } from "./money";

/** The sentence a policyholder sees about an effective-date correction. */
export function describeCorrectionForCustomer(p: CorrectionPreview, coverageName: string): string {
  const lead = `We corrected the start date of your ${coverageName} from ${formatDate(p.oldEffectiveOn)} to ${formatDate(p.newEffectiveOn)}.`;
  if (p.netCents === 0) return `${lead} Your balance doesn't change.`;
  const days = Math.abs(daysBetween(p.oldEffectiveOn, p.newEffectiveOn));
  const when = `${days} ${days === 1 ? "day" : "days"} ${compareDates(p.newEffectiveOn, p.oldEffectiveOn) < 0 ? "earlier" : "later"}`;
  return p.netCents > 0
    ? `${lead} Because it started ${when}, you owe ${formatUSD(p.netCents)} more.`
    : `${lead} Because it started ${when}, you have a ${formatUSD(-p.netCents)} credit.`;
}
