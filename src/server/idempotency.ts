import { eq } from "drizzle-orm";
import { idempotencyKeys } from "@/db/schema";
import type { Result } from "@/domain/result";
import type { Tx } from "./db-types";

/**
 * Runs `run` at most once per key. A repeat with the same key returns the stored result.
 * Failed results aren't stored, so the same key can be retried after fixing the input.
 */
export async function withIdempotency<T>(tx: Tx, key: string, action: string, run: () => Promise<Result<T>>): Promise<Result<T>> {
  const [claimed] = await tx
    .insert(idempotencyKeys)
    .values({ key, action })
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
