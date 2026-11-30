"use client";

import { useCallback, useState } from "react";

/** A fresh UUID per form session; call `renew()` when the dialog opens again. */
export function useIdempotencyKey() {
  const [key, setKey] = useState(() => crypto.randomUUID());
  const renew = useCallback(() => setKey(crypto.randomUUID()), []);
  return [key, renew] as const;
}
