"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Money } from "@/components/money";
import { PreviewLine } from "@/components/policy/preview-line";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { COVERAGES } from "@/domain/catalog";
import { chargeInForce, currentEffectiveOn } from "@/domain/charge-in-force";
import { formatDate } from "@/domain/dates";
import type { CoverageLine, PolicySnapshot } from "@/domain/types";
import { planVoid } from "@/domain/void";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { voidEndorsementAction } from "@/server/actions/endorsements";

export function VoidEndorsementDialog({ snapshot, line, onOpenChange }: { snapshot: PolicySnapshot; line: CoverageLine; onOpenChange: (open: boolean) => void }) {
  const name = COVERAGES[line.coverageCode].name;
  const current = chargeInForce(snapshot, line.id);
  const effectiveOn = currentEffectiveOn(snapshot, line.id) ?? line.effectiveOn;
  const plan = useMemo(() => planVoid(snapshot, { coverageLineId: line.id }), [snapshot, line.id]);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [key, renewKey] = useIdempotencyKey();
  const reasonOk = reason.trim().length >= 5;

  const confirm = () => {
    if (!plan.ok || !current || !reasonOk) return;
    setError(null);
    startTransition(async () => {
      const res = await voidEndorsementAction({ policyId: snapshot.id, coverageLineId: line.id, reason, expectedChargeEntryId: current.id, idempotencyKey: key });
      if (!res.ok) {
        setError(res.error.message);
        renewKey();
        return;
      }
      toast.success(`${name} removed.`);
      onOpenChange(false);
    });
  };

  const after = plan.ok ? plan.value.preview.balanceAfterCents : 0;

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Remove {name}?</DialogTitle>
          <DialogDescription>
            Use this when the coverage was added by mistake. It's removed from the day it started ({formatDate(effectiveOn)}), and its full charge is reversed. The original charge stays visible on the statement.
          </DialogDescription>
        </DialogHeader>
        {plan.ok ? (
          <div className="space-y-3 rounded-xl bg-muted p-4 text-sm">
            <PreviewLine label="Charge reversed" value={<Money cents={-plan.value.preview.reversedChargeCents} />} hint={current?.explanation.text} />
            <PreviewLine
              label={after < 0 ? "Customer's credit after this" : "Amount due after this"}
              value={<Money cents={Math.abs(after)} className={after < 0 ? "text-success" : undefined} />}
              strong
            />
          </div>
        ) : (
          <p className="text-sm text-destructive">{plan.error.message}</p>
        )}
        <Field data-invalid={reason.length > 0 && !reasonOk}>
          <FieldLabel htmlFor="voidReason">Reason (required)</FieldLabel>
          <Textarea id="voidReason" rows={2} placeholder="e.g. Added to the wrong policy" value={reason} onChange={(e) => setReason(e.target.value)} />
          {reason.length > 0 && !reasonOk && <FieldError>Add a short reason (at least 5 characters).</FieldError>}
        </Field>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Keep it
          </Button>
          <Button variant="destructive" disabled={pending || !plan.ok || !reasonOk} onClick={confirm}>
            {pending ? "Removing…" : `Remove ${name}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
