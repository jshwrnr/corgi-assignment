import { asc, eq } from "drizzle-orm";
import { coverageLines, ledgerEntries, policies } from "@/db/schema";
import { COVERAGE_CODES } from "@/domain/catalog";
import type { PolicySnapshot } from "@/domain/types";
import type { DbOrTx } from "../db-types";

/** Loads a policy as the domain sees it. With `forUpdate`, locks the policy row for the rest of the transaction. */
export async function loadPolicySnapshot(
  tx: DbOrTx,
  policyId: string,
  opts: { forUpdate?: boolean } = {},
): Promise<PolicySnapshot | null> {
  const base = tx.select().from(policies).where(eq(policies.id, policyId)).limit(1);
  const [policy] = opts.forUpdate ? await base.for("update") : await base;
  if (!policy) return null;
  const [lines, entries] = await Promise.all([
    tx.select().from(coverageLines).where(eq(coverageLines.policyId, policyId)),
    tx.select().from(ledgerEntries).where(eq(ledgerEntries.policyId, policyId)).orderBy(asc(ledgerEntries.seq)),
  ]);
  return {
    id: policy.id,
    startOn: policy.startOn,
    endOn: policy.endOn,
    status: policy.status,
    cancelledOn: policy.cancelledOn,
    // Lines issued together share created_at; break ties by catalog order (General Liability first).
    lines: lines
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || COVERAGE_CODES.indexOf(a.coverageCode) - COVERAGE_CODES.indexOf(b.coverageCode))
      .map((l) => ({
      id: l.id,
      coverageCode: l.coverageCode,
      annualPremiumCents: l.annualPremiumCents,
      effectiveOn: l.effectiveOn,
      status: l.status,
      source: l.source,
    })),
    entries: entries.map((e) => ({
      id: e.id,
      type: e.type,
      amountCents: e.amountCents,
      coverageLineId: e.coverageLineId,
      reversesEntryId: e.reversesEntryId,
      paymentId: e.paymentId,
      policyEventId: e.policyEventId,
      postedOn: e.postedOn,
      coverageEffectiveOn: e.coverageEffectiveOn,
      createdAt: e.createdAt.toISOString(),
      seq: e.seq,
      explanation: e.explanation,
    })),
  };
}
