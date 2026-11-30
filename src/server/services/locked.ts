import { err, type Result } from "@/domain/result";
import type { PolicySnapshot } from "@/domain/types";
import type { AppDb, Tx } from "../db-types";
import { withIdempotency } from "../idempotency";
import { loadPolicySnapshot } from "../ledger/snapshot";

/**
 * The shape of every ledger write: one transaction, idempotent by key, policy row locked,
 * snapshot loaded *inside* the lock, then `run` plans and posts.
 */
export function withLockedPolicy<T>(
  db: AppDb,
  args: { policyId: string; idempotencyKey: string; action: string },
  run: (tx: Tx, snapshot: PolicySnapshot) => Promise<Result<T>>,
): Promise<Result<T>> {
  return db.transaction((tx) =>
    withIdempotency<T>(tx, args.idempotencyKey, args.action, async () => {
      const snapshot = await loadPolicySnapshot(tx, args.policyId, { forUpdate: true });
      if (!snapshot) return err("policy_not_found", "That policy doesn't exist.");
      return run(tx, snapshot);
    }),
  );
}

export const STALE_PREVIEW_MESSAGE = "This policy changed while you were looking. We've refreshed the numbers — please check them again.";
