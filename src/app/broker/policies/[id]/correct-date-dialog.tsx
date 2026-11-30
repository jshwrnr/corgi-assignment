"use client";

import { ArrowRight } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { DateInput } from "@/components/date-input";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { COVERAGES } from "@/domain/catalog";
import { chargeInForce, currentEffectiveOn } from "@/domain/charge-in-force";
import { planEffectiveDateCorrection } from "@/domain/correction";
import { describeCorrectionForCustomer } from "@/domain/customer-copy";
import { addDays, daysBetween, formatDate } from "@/domain/dates";
import type { CoverageLine, PolicySnapshot } from "@/domain/types";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { cn } from "@/lib/utils";
import { correctEffectiveDateAction } from "@/server/actions/endorsements";

export function CorrectDateDialog({ snapshot, line, open, onOpenChange }: { snapshot: PolicySnapshot; line: CoverageLine; open: boolean; onOpenChange: (open: boolean) => void }) {
  const name = COVERAGES[line.coverageCode].name;
  const current = chargeInForce(snapshot, line.id);
  const oldDate = currentEffectiveOn(snapshot, line.id) ?? line.effectiveOn;
  const [newDate, setNewDate] = useState(oldDate);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [key, renewKey] = useIdempotencyKey();

  const plan = useMemo(() => {
    try {
      return planEffectiveDateCorrection(snapshot, { coverageLineId: line.id, newEffectiveOn: newDate });
    } catch {
      return null;
    }
  }, [snapshot, line.id, newDate]);
  const p = plan?.ok ? plan.value.preview : null;
  const reasonOk = reason.trim().length >= 5;

  const confirm = () => {
    if (!plan?.ok || !current || !reasonOk) return;
    setError(null);
    startTransition(async () => {
      const res = await correctEffectiveDateAction({
        policyId: snapshot.id,
        coverageLineId: line.id,
        newEffectiveOn: newDate,
        reason,
        expectedChargeEntryId: current.id,
        expectedNewChargeCents: plan.value.preview.newChargeCents,
        idempotencyKey: key,
      });
      if (!res.ok) {
        setError(res.error.message);
        renewKey();
        return;
      }
      toast.success(`${name} now starts ${formatDate(newDate)}.`);
      onOpenChange(false);
    });
  };

  const newEntry = plan?.ok ? plan.value.entries[1] : null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (next) {
          setNewDate(oldDate);
          setReason("");
          setError(null);
          renewKey();
        }
      }}
    >
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Fix the effective date of {name}</DialogTitle>
          <DialogDescription>
            The original charge stays on record. We reverse it and charge again from the corrected date, so both are visible on the statement.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={plan?.ok === false}>
            <FieldLabel htmlFor="newDate">Correct effective date</FieldLabel>
            <DateInput id="newDate" value={newDate} min={snapshot.startOn} max={addDays(snapshot.endOn, -1)} onChange={(e) => setNewDate(e.target.value)} />
            {plan?.ok === false && plan.error.code !== "same_date" && <FieldError>{plan.error.message}</FieldError>}
          </Field>
          <Field data-invalid={reason.length > 0 && !reasonOk}>
            <FieldLabel htmlFor="reason">Reason (required)</FieldLabel>
            <Textarea id="reason" rows={2} placeholder="e.g. Signed contract shows cover started Oct 25" value={reason} onChange={(e) => setReason(e.target.value)} />
            {reason.length > 0 && !reasonOk && <FieldError>Add a short reason (at least 5 characters).</FieldError>}
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-stretch">
          <div className="space-y-1 rounded-xl border p-4 text-sm">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Recorded</p>
            <p className="font-medium">{formatDate(oldDate)}</p>
            <p className="text-muted-foreground">{daysBetween(oldDate, snapshot.endOn)} days of cover</p>
            <p className="font-heading text-xl">{current ? <Money cents={current.amountCents} /> : "—"}</p>
            {current && <p className="text-xs text-muted-foreground">{current.explanation.text}</p>}
          </div>
          <ArrowRight className="hidden size-5 self-center text-muted-foreground sm:block" />
          <div className={cn("space-y-1 rounded-xl border p-4 text-sm", p && "border-primary/40 bg-primary/5")}>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Corrected</p>
            <p className="font-medium">{formatDate(newDate || oldDate)}</p>
            <p className="text-muted-foreground">{p ? `${daysBetween(p.newEffectiveOn, snapshot.endOn)} days of cover` : "Pick a different date"}</p>
            <p className="font-heading text-xl">{p ? <Money cents={p.newChargeCents} /> : "—"}</p>
            {newEntry && <p className="text-xs text-muted-foreground">{newEntry.explanation.text}</p>}
          </div>
        </div>

        {p && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-muted p-4">
              <p className="text-sm text-muted-foreground">Net change</p>
              <p className={cn("font-heading text-3xl font-medium", p.netCents > 0 ? "text-primary" : p.netCents < 0 ? "text-success" : undefined)}>
                <Money cents={p.netCents} signed />
              </p>
              <p className="text-xs text-muted-foreground">
                <Money cents={p.newChargeCents} /> new − <Money cents={p.oldChargeCents} /> original. Balance <Money cents={p.balanceBeforeCents} /> → <Money cents={p.balanceAfterCents} />
                {p.balanceAfterCents < 0 && " (credit)"}.
              </p>
            </div>
            <div className="rounded-xl border border-dashed p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">What the customer will see</p>
              <p className="mt-1 text-sm">{describeCorrectionForCustomer(p, name)}</p>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={pending || !p || !reasonOk} onClick={confirm}>
            {pending ? "Saving…" : "Confirm correction"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
