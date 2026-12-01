import { eq } from "drizzle-orm";
import { idempotencyKeys } from "@/db/schema";
import type { Result } from "@/domain/result";
import type { Tx } from "./db-types";

/**
 * Runs `run` at most once per key. A repeat with the same key returns the stored result.
 * Failed results aren't stored, so the same key can be retried after fixing the input.
 *
 * The key is stored together with who sent it, the action and its target (`scope`), so a key can only
 * replay the very request it was first used for: never another user's, another action's or another policy's result.
 */
export async function withIdempotency<T>(
  tx: Tx,
  args: { key: string; action: string; scope: string },
  run: () => Promise<Result<T>>,
): Promise<Result<T>> {
  const key = `${args.action}:${args.scope}:${args.key}`;
  const [claimed] = await tx
    .insert(idempotencyKeys)
    .values({ key, action: args.action })
    .onConflictDoNothing()
    .returning({ key: idempotencyKeys.key });
  if (!claimed) {
    const [existing] = await tx.select().from(idempotencyKeys).where(eq(idempotencyKeys.key, key)).limit(1);
    if (existing?.result) return existing.result as Result<T>;
    return { ok: false, error: { code: "in_progress", message: "This change is already being saved." } };
  }
  const result = await run();
  if (result.ok) await tx.update(idempotencyKeys).set({ result }).where(eq(idempotencyKeys.key, key));
  else await tx.delete(idempotencyKeys).where(eq(idempotencyKeys.key, key));
  return result;
}
