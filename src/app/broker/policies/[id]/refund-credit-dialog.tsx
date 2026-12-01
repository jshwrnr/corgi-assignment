"use client";

import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Money } from "@/components/money";
import { PreviewLine } from "@/components/policy/preview-line";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatUSD } from "@/domain/money";
import { planRefund } from "@/domain/refunds";
import { useSave } from "@/hooks/use-save";
import { refundToast } from "@/lib/refund-message";
import { refundCreditAction } from "@/server/actions/refunds";
import type { PaymentView } from "@/server/services/policy-view";

/** Broker sends the customer's credit back through Stripe, split across their payments newest-first. */
export function RefundCreditDialog({ policyId, creditCents, payments }: { policyId: string; creditCents: number; payments: PaymentView[] }) {
  const [open, setOpen] = useState(false);
  const { pending, error, save, reset } = useSave();
  if (creditCents <= 0) return null;

  // The same plan the server makes (and checks again under the policy lock) when the broker confirms.
  const plan = planRefund(creditCents, payments);
  const refundPending = !plan.ok && plan.error.code === "refund_pending";
  const retrying = plan.ok && plan.value.kind === "retry";
  const totalCents = plan.ok ? plan.value.parts.reduce((s, p) => s + p.amountCents, 0) : creditCents;
  const label = retrying ? `Retry ${formatUSD(totalCents)} refund` : `Refund ${formatUSD(creditCents)}`;

  const confirm = () =>
    save(
      (idempotencyKey) => refundCreditAction({ policyId, expectedCreditCents: creditCents, idempotencyKey }),
      (value) => {
        const note = refundToast({ ok: true, value });
        (note.kind === "warning" ? toast.warning : toast.success)(note.text);
        setOpen(false);
      },
    );

  return (
    <>
      <Button
        variant="outline"
        onClick={() => {
          reset();
          setOpen(true);
        }}
        disabled={refundPending}
      >
        <RotateCcw /> {refundPending ? "Refund on its way" : retrying ? label : `Refund ${formatUSD(creditCents)} credit`}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Refund the customer's credit</DialogTitle>
            <DialogDescription>
              {retrying
                ? "Stripe didn't confirm the last refund request. Sending it again is safe: Stripe recognises it and never refunds twice."
                : "The customer paid more than they owe. This sends the credit back to how they paid, through Stripe (test mode)."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 rounded-xl bg-muted p-4 text-sm">
            {plan.ok ? (
              plan.value.parts.map((part) => (
                <PreviewLine key={part.sourcePaymentId} label={`Back to payment ${part.paymentIntentId}`} value={<Money cents={part.amountCents} />} />
              ))
            ) : (
              <p className="text-destructive">{plan.error.message}</p>
            )}
            <PreviewLine label="Total refund" value={<Money cents={totalCents} />} strong />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Not now
            </Button>
            <Button disabled={pending || !plan.ok} onClick={confirm}>
              {pending ? "Refunding…" : label}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
