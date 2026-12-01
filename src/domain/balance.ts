import type { Cents } from "./money";
import type { LedgerEntry } from "./types";

export interface Balance {
  /** Sum of all entries. Positive = owed by the customer; negative = credit. */
  balanceCents: Cents;
  amountDueCents: Cents;
  creditCents: Cents;
}

export function computeBalance(entries: Pick<LedgerEntry, "amountCents">[]): Balance {
  const balanceCents = entries.reduce((s, e) => s + e.amountCents, 0);
  return { balanceCents, amountDueCents: Math.max(0, balanceCents), creditCents: Math.max(0, -balanceCents) };
}

/** Money that moved through Stripe. Everything else in the ledger is premium: charges, reversals and credits. */
const MONEY_MOVEMENTS: readonly LedgerEntry["type"][] = ["payment", "refund"];

export interface LedgerSummary extends Balance {
  /** Premium net of reversals and credits. */
  chargedCents: Cents;
  /** Payments minus refunds. */
  paidCents: Cents;
}

/** The three numbers on a policy: charged − paid = balance (amount due, or credit when negative). */
export function summarizeLedger(entries: Pick<LedgerEntry, "type" | "amountCents">[]): LedgerSummary {
  const chargedCents = entries.filter((e) => !MONEY_MOVEMENTS.includes(e.type)).reduce((s, e) => s + e.amountCents, 0);
  const paidCents = -entries.filter((e) => MONEY_MOVEMENTS.includes(e.type)).reduce((s, e) => s + e.amountCents, 0);
  return { chargedCents, paidCents, ...computeBalance(entries) };
}
