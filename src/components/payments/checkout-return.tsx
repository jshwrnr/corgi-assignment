"use client";

import { CheckCircle2, Info } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";

/**
 * After Stripe sends the customer back: a short message, and a quiet refresh every few seconds
 * while a payment is still being confirmed (the webhook usually lands within seconds).
 */
export function CheckoutReturn({ waiting }: { waiting: boolean }) {
  const router = useRouter();
  const checkout = useSearchParams().get("checkout");

  useEffect(() => {
    // Only poll right after returning from Stripe, not on every visit with a pending row.
    if (!waiting || checkout !== "success") return;
    let ticks = 0;
    const id = setInterval(() => {
      ticks += 1;
      router.refresh();
      if (ticks >= 20) clearInterval(id);
    }, 3000);
    return () => clearInterval(id);
  }, [waiting, checkout, router]);

  if (checkout === "success") {
    return (
      <div className="flex items-start gap-3 rounded-2xl bg-success/10 p-4 text-sm text-success">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
        <p>{waiting ? "Thanks! We're confirming your payment with Stripe — this page updates on its own." : "Thanks! Your payment is confirmed and on your statement below."}</p>
      </div>
    );
  }
  if (checkout === "cancelled") {
    return (
      <div className="flex items-start gap-3 rounded-2xl bg-muted p-4 text-sm text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" />
        <p>No payment was taken. You can pay whenever you're ready.</p>
      </div>
    );
  }
  return null;
}
