"use client";

import { Lock } from "lucide-react";
import { useState, useTransition } from "react";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { startCheckoutAction } from "@/server/actions/checkout";

/** Sends the policyholder to Stripe's hosted checkout (test mode) for the amount due. */
export function PayButton({ policyId, amountCents }: { policyId: string; amountCents: number }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [key, renewKey] = useIdempotencyKey();

  const pay = () => {
    setError(null);
    startTransition(async () => {
      try {
        const res = await startCheckoutAction({ policyId, idempotencyKey: key });
        if (!res.ok) {
          setError(res.error.message);
          renewKey();
          return;
        }
        window.location.assign(res.value.url);
      } catch {
        setError("We couldn't open the payment page. Please try again.");
        renewKey();
      }
    });
  };

  return (
    <div className="text-right">
      <Button size="lg" onClick={pay} disabled={pending}>
        {pending ? "Opening secure checkout…" : (
          <>
            Pay <Money cents={amountCents} />
          </>
        )}
      </Button>
      <p className="mt-1 flex items-center justify-end gap-1 text-xs text-muted-foreground">
        <Lock className="size-3" /> Card or US bank account, via Stripe (test mode)
      </p>
      {error && (
        <p role="alert" className="mt-1 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
