import type { CalendarDate } from "./dates";
import type { Cents } from "./money";

export type CoverageCode = "gl" | "hnoa" | "cyber" | "increased_limits";

export type LedgerEntryType =
  | "premium_charge"
  | "endorsement_charge"
  | "correction_reversal"
  | "correction_charge"
  | "void_reversal"
  | "cancellation_credit"
  | "payment"
  | "refund";

/** Charge types that can be "in force" for a coverage line. */
export const CHARGE_TYPES: readonly LedgerEntryType[] = ["premium_charge", "endorsement_charge", "correction_charge"];

export interface Explanation {
  /** Short row label, e.g. "Cyber add-on — endorsement". */
  label: string;
  /** Plain-English calculation. */
  text: string;
  /** e.g. "round(annual × coveredDays / yearDays)". */
  formula: string;
  inputs: Record<string, string | number>;
}

export interface CoverageLine {
  id: string;
  coverageCode: CoverageCode;
  annualPremiumCents: Cents;
  effectiveOn: CalendarDate;
  status: "active" | "voided";
  source: "issuance" | "endorsement";
}

export interface LedgerEntry {
  id: string;
  type: LedgerEntryType;
  /** Positive = customer owes more; negative = customer owes less. */
  amountCents: Cents;
  coverageLineId: string | null;
  reversesEntryId: string | null;
  paymentId: string | null;
  policyEventId: string | null;
  /** The business date it was posted on: the (demo) clock's "today" when the change was made. */
  postedOn: CalendarDate;
  /**
   * The coverage start date the amount was computed from: for a charge, the date it's charged from; for a reversal,
   * the reversed charge's. Null for entries that don't price a coverage (payments, refunds, cancellation credits).
   */
  coverageEffectiveOn: CalendarDate | null;
  createdAt: string;
  /** Strictly increasing insertion order (DB identity). Breaks ties between rows written in one transaction. */
  seq: number;
  explanation: Explanation;
}

export type LedgerEntryDraft = Omit<LedgerEntry, "id" | "paymentId" | "policyEventId" | "postedOn" | "createdAt" | "seq">;

export interface PolicySnapshot {
  id: string;
  startOn: CalendarDate;
  endOn: CalendarDate;
  status: "active" | "cancelled";
  cancelledOn: CalendarDate | null;
  lines: CoverageLine[];
  entries: LedgerEntry[];
}
