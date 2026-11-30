"use client";

import { Info } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { DateInput } from "@/components/date-input";
import { Money } from "@/components/money";
import { PreviewLine } from "@/components/policy/preview-line";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { planCancellation } from "@/domain/cancellation";
import { COVERAGES } from "@/domain/catalog";
import { addDays, type CalendarDate, compareDates, formatDate, isWithin } from "@/domain/dates";
import type { PolicySnapshot } from "@/domain/types";
import { useSave } from "@/hooks/use-save";
import { refundToast } from "@/lib/refund-message";
import { cancelPolicyAction } from "@/server/actions/cancellation";

export function CancelPolicyDialog({ snapshot, asOf }: { snapshot: PolicySnapshot; asOf: CalendarDate }) {
  const [open, setOpen] = useState(false);
  if (snapshot.status !== "active") return null;
  return (
    <>
      <Button variant="outline" className="text-destructive" onClick={() => setOpen(true)}>
        Cancel policy
      </Button>
      {open && <CancelPolicyDialogBody snapshot={snapshot} asOf={asOf} onClose={() => setOpen(false)} />}
    </>
  );
}

function CancelPolicyDialogBody({ snapshot, asOf, onClose }: { snapshot: PolicySnapshot; asOf: CalendarDate; onClose: () => void }) {
  const defaultDate = isWithin(asOf, snapshot.startOn, snapshot.endOn) ? asOf : compareDates(asOf, snapshot.startOn) < 0 ? snapshot.startOn : addDays(snapshot.endOn, -1);
  const [cancelOn, setCancelOn] = useState(defaultDate);
  const [reason, setReason] = useState("");
  const { pending, error, save } = useSave();
  const reasonOk = reason.trim().length >= 5;

  const plan = useMemo(() => {
    try {
      return planCancellation(snapshot, { cancelOn });
    } catch {
      return null;
    }
  }, [snapshot, cancelOn]);
  const p = plan?.ok ? plan.value.preview : null;

  const confirm = () => {
    if (!p || !reasonOk) return;
    const expectedTotalCreditCents = p.totalCreditCents;
    save(
      (idempotencyKey) => cancelPolicyAction({ policyId: snapshot.id, cancelOn, reason, expectedTotalCreditCents, idempotencyKey }),
      (value) => {
        const refund = (value as { refund?: Parameters<typeof refundToast>[0] | null }).refund;
        const note = refund ? refundToast(refund) : null;
        (note?.kind === "warning" ? toast.warning : toast.success)(`Policy cancelled from ${formatDate(cancelOn)}.`, { description: note?.text });
        onClose();
      },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Cancel this policy</DialogTitle>
          <DialogDescription className="flex items-start gap-1">
            Pro-rata: the customer only pays for the days they were covered. The unearned part of every coverage is credited back.
            <Tooltip>
              <TooltipTrigger asChild>
                <Info className="mt-0.5 size-3.5 shrink-0" />
              </TooltipTrigger>
              <TooltipContent className="max-w-72">
                Unearned premium is the part of the price for days after the cancellation date. Some insurers keep a penalty instead (short-rate); we don't.
              </TooltipContent>
            </Tooltip>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Field data-invalid={plan?.ok === false}>
            <FieldLabel htmlFor="cancelOn">Cancellation date</FieldLabel>
            <DateInput id="cancelOn" value={cancelOn} min={snapshot.startOn} max={addDays(snapshot.endOn, -1)} onChange={(e) => setCancelOn(e.target.value)} />
            {plan?.ok === false && <FieldError>{plan.error.message}</FieldError>}
            {plan === null && <FieldError>Enter a valid date.</FieldError>}
          </Field>
          <Field data-invalid={reason.length > 0 && !reasonOk}>
            <FieldLabel htmlFor="cancelReason">Reason (required)</FieldLabel>
            <Textarea id="cancelReason" rows={2} placeholder="e.g. Business sold" value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        </div>

        {p && (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Coverage</TableHead>
                  <TableHead className="text-right">Charged</TableHead>
                  <TableHead className="text-right">Unearned days</TableHead>
                  <TableHead className="text-right">Credit</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {p.lines.map((l, i) => (
                  <TableRow key={l.coverageLineId}>
                    <TableCell className="whitespace-normal">
                      <p className="font-medium">{COVERAGES[l.coverageCode].name}</p>
                      <p className="text-xs text-muted-foreground">{plan?.ok && plan.value.entries[i]?.explanation.text}</p>
                    </TableCell>
                    <TableCell className="text-right">
                      <Money cents={l.chargeInForceCents} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{l.unearnedDays}</TableCell>
                    <TableCell className="text-right">
                      <Money cents={-l.creditCents} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="space-y-2 rounded-xl bg-muted p-4 text-sm">
              <PreviewLine label="Unearned premium credited" value={<Money cents={-p.totalCreditCents} />} />
              <PreviewLine label="Balance before" value={<Money cents={p.balanceBeforeCents} />} />
              {p.refundDueCents > 0 ? (
                <PreviewLine
                  label="Refund due to the customer"
                  value={<Money cents={p.refundDueCents} className="text-success" />}
                  hint="Paid more than the premium they've earned. We'll refund it through Stripe as soon as you confirm."
                  strong
                />
              ) : (
                <PreviewLine label="Still owed (earned premium)" value={<Money cents={p.amountDueCents} />} hint="Premium for the days they were covered that hasn't been paid yet." strong />
              )}
            </div>
          </>
        )}

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Keep policy
          </Button>
          <Button variant="destructive" disabled={pending || !p || !reasonOk} onClick={confirm}>
            {pending ? "Cancelling…" : "Cancel policy"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
