import type { CalendarDate } from "./dates";
import type { Cents } from "./money";
import { buildStatement, type StatementRow } from "./statement";
import type { LedgerEntry } from "./types";

export type GroupEventType = "endorsement_corrected" | "endorsement_voided" | "policy_cancelled";

export type StatementItem =
  | { kind: "entry"; row: StatementRow }
  | {
      kind: "group";
      eventId: string;
      eventType: GroupEventType;
      reason: string | null;
      effectiveOn: CalendarDate;
      rows: StatementRow[];
      netCents: Cents;
      balanceAfterCents: Cents;
    };

const GROUP_TYPES = new Set<string>(["endorsement_corrected", "endorsement_voided", "policy_cancelled"]);

/** Statement rows in order, with the rows of one correction / removal / cancellation collapsed into a group. */
export function buildStatementView(
  entries: LedgerEntry[],
  events: { id: string; type: string; reason: string | null; effectiveOn: CalendarDate }[],
): StatementItem[] {
  const byId = new Map(events.map((e) => [e.id, e]));
  const items: StatementItem[] = [];
  for (const row of buildStatement(entries)) {
    const event = row.groupId ? byId.get(row.groupId) : undefined;
    if (!event || !GROUP_TYPES.has(event.type)) {
      items.push({ kind: "entry", row });
      continue;
    }
    const last = items.at(-1);
    if (last?.kind === "group" && last.eventId === event.id) {
      last.rows.push(row);
      last.netCents += row.entry.amountCents;
      last.balanceAfterCents = row.runningBalanceCents;
    } else {
      items.push({
        kind: "group",
        eventId: event.id,
        eventType: event.type as GroupEventType,
        reason: event.reason,
        effectiveOn: event.effectiveOn,
        rows: [row],
        netCents: row.entry.amountCents,
        balanceAfterCents: row.runningBalanceCents,
      });
    }
  }
  return items;
}
