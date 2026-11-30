import { compareDates } from "./dates";
import type { Cents } from "./money";
import type { LedgerEntry, LedgerEntryType } from "./types";

export interface StatementRow {
  entry: LedgerEntry;
  runningBalanceCents: Cents;
  isReversed: boolean;
  reversedByEntryId: string | null;
  /** Entries from one correction/void/cancellation share a group (their policy event). */
  groupId: string | null;
}

const GROUPED: readonly LedgerEntryType[] = ["correction_reversal", "correction_charge", "void_reversal", "cancellation_credit"];

export function buildStatement(entries: LedgerEntry[]): StatementRow[] {
  const reversedBy = new Map<string, string>();
  for (const e of entries) if (e.reversesEntryId) reversedBy.set(e.reversesEntryId, e.id);

  const sorted = [...entries].sort(
    (a, b) => compareDates(a.effectiveOn, b.effectiveOn) || a.createdAt.localeCompare(b.createdAt),
  );
  let running = 0;
  return sorted.map((entry) => {
    running += entry.amountCents;
    const by = reversedBy.get(entry.id) ?? null;
    return {
      entry,
      runningBalanceCents: running,
      isReversed: by !== null,
      reversedByEntryId: by,
      groupId: GROUPED.includes(entry.type) ? entry.policyEventId : null,
    };
  });
}
