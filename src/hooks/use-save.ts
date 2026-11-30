"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Result } from "@/domain/result";
import { needsFreshData, UNKNOWN_SAVE_ERROR } from "@/lib/dialog-errors";
import { useIdempotencyKey } from "./use-idempotency-key";

/**
 * Shared confirm behaviour for every ledger-changing dialog:
 * one idempotency key per attempt, inline errors, a page refresh when the data was stale,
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
        if (res.ok) return onOk(res.value);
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

  return { pending, error, save };
}
