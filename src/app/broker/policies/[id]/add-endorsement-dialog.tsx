"use client";

import { Plus } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { DateInput } from "@/components/date-input";
import { Money } from "@/components/money";
import { PreviewLine } from "@/components/policy/preview-line";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { computeBalance } from "@/domain/balance";
import { COVERAGE_CODES, COVERAGES } from "@/domain/catalog";
import { addDays, type CalendarDate, compareDates, formatDate, isWithin } from "@/domain/dates";
import { planEndorsement } from "@/domain/endorsement";
import { formatUSD } from "@/domain/money";
import type { CoverageCode, PolicySnapshot } from "@/domain/types";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { cn } from "@/lib/utils";
import { addEndorsementAction } from "@/server/actions/endorsements";

export function availableAddOns(snapshot: PolicySnapshot): CoverageCode[] {
  return COVERAGE_CODES.filter((c) => COVERAGES[c].kind === "addon" && !snapshot.lines.some((l) => l.coverageCode === c && l.status === "active"));
}

export function AddEndorsementDialog({ snapshot, asOf }: { snapshot: PolicySnapshot; asOf: CalendarDate }) {
  const options = availableAddOns(snapshot);
  const defaultDate = isWithin(asOf, snapshot.startOn, snapshot.endOn) ? asOf : compareDates(asOf, snapshot.startOn) < 0 ? snapshot.startOn : addDays(snapshot.endOn, -1);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState<CoverageCode | null>(options[0] ?? null);
  const [effectiveOn, setEffectiveOn] = useState(defaultDate);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [key, renewKey] = useIdempotencyKey();

  const plan = useMemo(() => {
    if (!code || !effectiveOn) return null;
    try {
      return planEndorsement(snapshot, { coverageLineId: "preview", coverageCode: code, annualPremiumCents: COVERAGES[code].annualPremiumCents, effectiveOn });
    } catch {
      return null;
    }
  }, [snapshot, code, effectiveOn]);
  const balanceBefore = computeBalance(snapshot.entries).balanceCents;

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      setCode(options[0] ?? null);
      setEffectiveOn(defaultDate);
      setError(null);
      renewKey();
    }
  };

  const confirm = () => {
    if (!code || !plan?.ok) return;
    setError(null);
    startTransition(async () => {
      const res = await addEndorsementAction({ policyId: snapshot.id, coverageCode: code as never, effectiveOn, expectedChargeCents: plan.value.amountCents, idempotencyKey: key });
      if (!res.ok) {
        setError(res.error.message);
        if (res.error.code === "stale_preview") renewKey();
        return;
      }
      toast.success(`${COVERAGES[code].name} added from ${formatDate(effectiveOn)}.`);
      setOpen(false);
    });
  };

  if (snapshot.status !== "active" || options.length === 0) return null;

  return (
    <>
      <Button variant="outline" onClick={() => onOpenChange(true)}>
        <Plus /> Add coverage
      </Button>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add coverage mid-term</DialogTitle>
            <DialogDescription>An endorsement adds coverage from a date you choose. It's charged by the day, from that date to the end of the policy.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {options.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => setCode(c)}
                className={cn("flex w-full items-center justify-between rounded-xl border p-3 text-left text-sm", code === c && "border-primary/40 bg-primary/5")}
              >
                <span className="font-medium">{COVERAGES[c].name}</span>
                <span className="tabular-nums text-muted-foreground">{formatUSD(COVERAGES[c].annualPremiumCents, { trimZeroCents: true })}/yr</span>
              </button>
            ))}
          </div>
          <Field>
            <FieldLabel htmlFor="effectiveOn">Effective date</FieldLabel>
            <DateInput id="effectiveOn" value={effectiveOn} min={snapshot.startOn} max={addDays(snapshot.endOn, -1)} onChange={(e) => setEffectiveOn(e.target.value)} />
            <FieldDescription>
              Policy runs {formatDate(snapshot.startOn)} → {formatDate(snapshot.endOn)}.
            </FieldDescription>
          </Field>
          <div className="space-y-3 rounded-xl bg-muted p-4 text-sm">
            {plan?.ok ? (
              <>
                <PreviewLine label="Additional premium" value={<Money cents={plan.value.amountCents} />} hint={plan.value.entries[0]!.explanation.text} strong />
                <PreviewLine label="Amount due after this change" value={<Money cents={Math.max(0, balanceBefore + plan.value.amountCents)} />} />
              </>
            ) : (
              <p className="text-destructive">{plan ? plan.error.message : "Choose a valid date."}</p>
            )}
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button disabled={pending || !plan?.ok} onClick={confirm}>
              {pending ? "Adding…" : "Add coverage"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
