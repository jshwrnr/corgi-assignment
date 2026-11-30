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
const safeDate = (v: unknown) => {
  try {
    return formatDate(str(v));
  } catch {
    return "—";
  }
};
const coverageName = (v: unknown) => (typeof v === "string" && v in COVERAGES ? COVERAGES[v as CoverageCode].name : "coverage");

/** A plain-English sentence for the policyholder about something that happened to their policy. */
export function describeEventForCustomer(event: { type: string; before: unknown; after: unknown }): string {
  const before = obj(event.before);
  const after = obj(event.after);
  switch (event.type) {
    case "policy_issued":
      return `Your policy started ${safeDate(after.startOn)} and runs to ${safeDate(after.endOn)}. The premium is ${formatUSD(num(after.totalCents))}.`;
    case "endorsement_added":
      return `We added ${coverageName(after.coverageCode)} to your policy from ${safeDate(after.effectiveOn)}. It costs ${formatUSD(num(after.chargeCents))} for the rest of the term.`;
    case "endorsement_voided":
      return `We removed ${coverageName(before.coverageCode)}, which was added by mistake. Its ${formatUSD(num(before.chargeCents))} charge was reversed.`;
    case "policy_cancelled": {
      const lead = `Your policy was cancelled from ${safeDate(after.cancelOn)}.`;
      const credit = formatUSD(num(after.totalCreditCents));
      const balance = num(after.balanceCents);
      if (balance > 0) return `${lead} ${credit} of unearned premium came off your bill, so ${formatUSD(balance)} is still due for the time you were covered.`;
      if (balance < 0) return `${lead} ${credit} of unearned premium was credited back, and that credit is being refunded to you.`;
      return `${lead} ${credit} of unearned premium was credited back, which settles your account.`;
    }
    case "endorsement_corrected": {
      // History is told in the past tense and doesn't depend on today's balance, so it stays true after payments.
      const oldOn = str(before.effectiveOn);
      const newOn = str(after.effectiveOn);
      const net = num(after.netCents);
      const lead = `We corrected the start date of your ${coverageName(after.coverageCode)} from ${safeDate(oldOn)} to ${safeDate(newOn)}.`;
      if (net === 0) return `${lead} Your balance didn't change.`;
      let days = 0;
      try {
        days = Math.abs(daysBetween(oldOn, newOn));
      } catch {
        return `${lead} ${net > 0 ? `This added ${formatUSD(net)} to your balance.` : `This took ${formatUSD(-net)} off your balance.`}`;
      }
      const because = `Because it started ${days} ${days === 1 ? "day" : "days"} ${newOn < oldOn ? "earlier" : "later"}`;
      return net > 0 ? `${lead} ${because}, this added ${formatUSD(net)} to your balance.` : `${lead} ${because}, this took ${formatUSD(-net)} off your balance.`;
    }
    default:
      return "Your policy was updated.";
  }
}

/** What a credit means for the customer, depending on whether the policy is still running. */
export function creditNote(status: "active" | "cancelled"): string {
  return status === "cancelled"
    ? "Your policy is cancelled, so this credit is being refunded to you."
    : "You paid more than you owe. This credit goes toward future charges, or your broker can refund it to you.";
}
