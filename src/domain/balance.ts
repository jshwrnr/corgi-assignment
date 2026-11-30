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
