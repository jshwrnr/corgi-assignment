"use client";

import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Money } from "@/components/money";
import { PreviewLine } from "@/components/policy/preview-line";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatUSD } from "@/domain/money";
import { allocateRefund } from "@/domain/refunds";
import { useSave } from "@/hooks/use-save";
import { refundToast } from "@/lib/refund-message";
import { refundCreditAction } from "@/server/actions/refunds";
import type { PaymentView } from "@/server/services/policy-view";

/** Broker sends the customer's credit back through Stripe, split across their payments newest-first. */
export function RefundCreditDialog({ policyId, creditCents, payments }: { policyId: string; creditCents: number; payments: PaymentView[] }) {
  const [open, setOpen] = useState(false);
  const { pending, error, save } = useSave();
  if (creditCents <= 0) return null;

  const refundPending = payments.some((p) => p.direction === "out" && p.status === "pending");
  const paid = payments.filter((p) => p.direction === "in" && p.status === "succeeded");
  const refunded = (id: string) =>
    payments.filter((r) => r.direction === "out" && r.refundsPaymentId === id && (r.status === "pending" || r.status === "succeeded")).reduce((s, r) => s + r.amountCents, 0);
  const split = allocateRefund(creditCents, paid.map((p) => ({ paymentId: p.id, amountCents: p.amountCents, refundedCents: refunded(p.id), succeededAt: p.succeededAt ?? p.createdAt })));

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
      <Button variant="outline" onClick={() => setOpen(true)} disabled={refundPending}>
        <RotateCcw /> {refundPending ? "Refund on its way" : `Refund ${formatUSD(creditCents)} credit`}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Refund the customer's credit</DialogTitle>
            <DialogDescription>The customer paid more than they owe. This sends the credit back to how they paid, through Stripe (test mode).</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 rounded-xl bg-muted p-4 text-sm">
            {split.ok ? (
              split.value.map((part) => {
                const source = paid.find((p) => p.id === part.paymentId);
                return <PreviewLine key={part.paymentId} label={`Back to payment ${source?.stripePaymentIntentId ?? ""}`} value={<Money cents={part.amountCents} />} />;
              })
            ) : (
              <p className="text-destructive">{split.error.message}</p>
            )}
            <PreviewLine label="Total refund" value={<Money cents={creditCents} />} strong />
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
            <Button disabled={pending || !split.ok} onClick={confirm}>
              {pending ? "Refunding…" : `Refund ${formatUSD(creditCents)}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
