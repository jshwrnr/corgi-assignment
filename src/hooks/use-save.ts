"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Result } from "@/domain/result";
import { needsFreshData, UNKNOWN_SAVE_ERROR } from "@/lib/dialog-errors";
import { useIdempotencyKey } from "./use-idempotency-key";

/**
 * Shared confirm behaviour for every ledger-changing dialog:
 * one idempotency key per change (kept across retries of a failed attempt, renewed after a save), inline errors, a page refresh when the data was stale,
 * and no crash if the request itself throws.
 */
export function useSave() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [key, renewKey] = useIdempotencyKey();

  function save<T>(run: (idempotencyKey: string) => Promise<Result<T>>, onOk: (value: T) => void) {
    setError(null);
    startTransition(async () => {
      try {
        const res = await run(key);
        if (res.ok) {
          // A dialog can stay mounted after it saves; its next submission is a new change and needs a new key,
          // otherwise the server would replay this one's stored result instead of saving it.
          renewKey();
          return onOk(res.value);
        }
        setError(res.error.message);
        renewKey();
        if (needsFreshData(res.error.code)) router.refresh();
      } catch {
        setError(UNKNOWN_SAVE_ERROR);
        renewKey();
        router.refresh();
      }
    });
  }

  /** Call when a dialog opens: no error left over from last time, and a fresh key. */
  function reset() {
    setError(null);
    renewKey();
  }

  return { pending, error, save, reset };
}
