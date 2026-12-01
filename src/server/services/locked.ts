import { eq } from "drizzle-orm";
import { payments, policies } from "@/db/schema";
import { err, type Result } from "@/domain/result";
import type { PolicySnapshot } from "@/domain/types";
import { canSeePolicy } from "../auth/access";
import type { SessionUser } from "../auth/session";
import type { AppDb, Tx } from "../db-types";
import { withIdempotency } from "../idempotency";
import { loadPolicySnapshot } from "../ledger/snapshot";

/**
 * The shape of every ledger write: one transaction, idempotent by key, policy row locked,
 * snapshot loaded *inside* the lock, then `run` plans and posts. A policy outside the actor's reach
 * (another organization's, or another business's) is reported as missing.
 */
export function withLockedPolicy<T>(
  db: AppDb,
  actor: SessionUser,
  args: { policyId: string; idempotencyKey: string; action: string },
  run: (tx: Tx, snapshot: PolicySnapshot) => Promise<Result<T>>,
): Promise<Result<T>> {
  return db.transaction((tx) =>
    withIdempotency<T>(tx, { key: args.idempotencyKey, action: args.action, scope: `${actor.userId}:${args.policyId}` }, async () => {
      const snapshot = await loadPolicySnapshot(tx, args.policyId, { forUpdate: true });
      if (!snapshot || !(await canSeePolicy(tx, actor, snapshot.id))) return err("policy_not_found", "That policy doesn't exist.");
      return run(tx, snapshot);
    }),
  );
}

export const STALE_PREVIEW_MESSAGE = "This policy changed while you were looking. We've refreshed the numbers — please check them again.";

/**
 * For webhooks: lock a payment (or refund) row, then its policy, so booking it can't interleave with a broker's change
 * (which holds the policy lock while it plans from the balance). Always payment first, then policy.
 */
export async function lockPayment(tx: Tx, paymentId: string) {
  const [payment] = await tx.select().from(payments).where(eq(payments.id, paymentId)).limit(1).for("update");
  if (!payment) return null;
  await tx.select({ id: policies.id }).from(policies).where(eq(policies.id, payment.policyId)).for("update");
  return payment;
}
