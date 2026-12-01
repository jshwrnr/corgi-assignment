import { ledgerEntries, policyEvents } from "@/db/schema";
import type { CalendarDate } from "@/domain/dates";
import type { LedgerEntryDraft } from "@/domain/types";
import type { Tx } from "../db-types";

export type PolicyEventType =
  | "policy_issued"
  | "endorsement_added"
  | "endorsement_corrected"
  | "endorsement_voided"
  | "policy_cancelled"
  | "payment_succeeded"
  | "payment_failed"
  | "refund_succeeded";

/** Writes one policy event and its ledger entries (in draft order). Call inside a transaction. */
export async function postChange(
  tx: Tx,
  args: {
    policyId: string;
    /** null for system actions (e.g. a Stripe webhook). */
    actorId: string | null;
    asOf: CalendarDate;
    event: { type: PolicyEventType; reason?: string; before?: unknown; after?: unknown };
    drafts: (LedgerEntryDraft & { paymentId?: string })[];
  },
): Promise<{ eventId: string; entryIds: string[] }> {
  const [event] = await tx
    .insert(policyEvents)
    .values({
      policyId: args.policyId,
      type: args.event.type,
      actorUserId: args.actorId,
      effectiveOn: args.asOf,
      reason: args.event.reason ?? null,
      before: args.event.before ?? null,
      after: args.event.after ?? null,
    })
    .returning({ id: policyEvents.id });
  if (!event) throw new Error("failed to insert policy event");

  const entryIds: string[] = [];
  // One insert per draft keeps seq in draft order (reversal before its replacement charge).
  for (const d of args.drafts) {
    const [row] = await tx
      .insert(ledgerEntries)
      .values({
        policyId: args.policyId,
        type: d.type,
        amountCents: d.amountCents,
        coverageLineId: d.coverageLineId,
        reversesEntryId: d.reversesEntryId,
        paymentId: d.paymentId ?? null,
        policyEventId: event.id,
        postedOn: args.asOf,
        coverageEffectiveOn: d.coverageEffectiveOn,
        createdBy: args.actorId,
        explanation: d.explanation,
      })
      .returning({ id: ledgerEntries.id });
    entryIds.push(row!.id);
  }
  return { eventId: event.id, entryIds };
}
