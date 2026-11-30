"use client";

import { Lock } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { startCheckoutAction } from "@/server/actions/checkout";

/** Sends the policyholder to Stripe's hosted checkout (test mode) for the amount due. */
export function PayButton({ policyId, amountCents }: { policyId: string; amountCents: number }) {
  const [pending, startTransition] = useTransition();
  const [key, renewKey] = useIdempotencyKey();

  const pay = () => {
    startTransition(async () => {
      try {
        const res = await startCheckoutAction({ policyId, idempotencyKey: key });
        if (!res.ok) {
          toast.error(res.error.message);
          renewKey();
          return;
        }
        window.location.assign(res.value.url);
      } catch {
        toast.error("We couldn't open the payment page. Please try again.");
        renewKey();
      }
    });
  };

  return (
    <div className="text-right">
      <Button onClick={pay} disabled={pending}>
        {pending ? "Opening secure checkout…" : (
          <>
            Pay <Money cents={amountCents} />
          </>
        )}
      </Button>
      <p className="mt-1 flex items-center justify-end gap-1 text-xs text-muted-foreground">
        <Lock className="size-3" /> Card or US bank account, via Stripe (test mode)
      </p>
    </div>
  );
}
