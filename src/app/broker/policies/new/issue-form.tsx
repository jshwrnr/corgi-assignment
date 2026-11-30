"use client";

import { Info, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { DatePicker } from "@/components/date-picker";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectGroup, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { COVERAGE_CODES, COVERAGES } from "@/domain/catalog";
import { addYears, type CalendarDate, daysBetween, parseCalendarDate } from "@/domain/dates";
import { formatUSD } from "@/domain/money";
import { planIssuance } from "@/domain/issuance";
import type { CoverageCode } from "@/domain/types";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { issuePolicyAction } from "@/server/actions/policies";
import { CustomerDialog, type NewCustomer } from "../../customers/add-customer-dialog";

const ADD_ONS = COVERAGE_CODES.filter((c) => COVERAGES[c].kind === "addon");
/** Sentinel Select value for the "New customer" row; never stored as the selection. */
const NEW_CUSTOMER = "__new_customer__";

function isDate(s: string) {
  try {
    parseCalendarDate(s);
    return true;
  } catch {
    return false;
  }
}

export function IssueForm({ customers: initialCustomers, defaultCustomerId, asOf }: { customers: { id: string; businessName: string }[]; defaultCustomerId?: string; asOf: CalendarDate }) {
  const router = useRouter();
  const [customers, setCustomers] = useState(initialCustomers);
  const [newCustomerOpen, setNewCustomerOpen] = useState(false);
  const [customerId, setCustomerId] = useState(defaultCustomerId ?? "");
  const [startOn, setStartOn] = useState<string>(asOf);
  const [endOn, setEndOn] = useState<string>(addYears(asOf, 1));
  const [endTouched, setEndTouched] = useState(false);
  const [addOns, setAddOns] = useState<CoverageCode[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [key] = useIdempotencyKey();

  const preview = useMemo(() => {
    if (!isDate(startOn) || !isDate(endOn)) return null;
    return planIssuance({
      startOn,
      endOn,
      lines: (["gl", ...addOns] as CoverageCode[]).map((code) => ({ coverageLineId: code, coverageCode: code, annualPremiumCents: COVERAGES[code].annualPremiumCents })),
    });
  }, [startOn, endOn, addOns]);

  const onStartChange = (v: string) => {
    setStartOn(v);
    if (!endTouched && isDate(v)) setEndOn(addYears(v, 1));
  };

  const onCustomerChange = (value: string) => {
    if (value === NEW_CUSTOMER) setNewCustomerOpen(true);
    else setCustomerId(value);
  };

  const onCustomerCreated = (customer: NewCustomer) => {
    setCustomers((prev) => [...prev, customer]);
    setCustomerId(customer.id);
  };

  const submit = () => {
    setError(null);
    if (!customerId) return setError("Choose a customer.");
    if (!preview?.ok) return setError(preview ? preview.error.message : "Enter valid dates.");
    startTransition(async () => {
      const res = await issuePolicyAction({ customerId, startOn, endOn, addOns: addOns as never, idempotencyKey: key });
      if (!res.ok) return setError(res.error.message);
      toast.success(`Policy ${res.value.policyNumber} issued.`);
      router.push(`/broker/policies/${res.value.policyId}`);
    });
  };

  if (customers.length === 0) {
    return (
      <div className="rounded-2xl bg-card p-6 text-sm">
        Add a customer first.{" "}
        <Link href="/broker/customers" className="text-primary underline-offset-4 hover:underline">
          Go to Customers
        </Link>
      </div>
    );
  }

  const termDays = isDate(startOn) && isDate(endOn) ? daysBetween(startOn, endOn) : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="space-y-6 rounded-2xl bg-card p-6">
        <FieldGroup>
          <Field>
            <FieldLabel>Customer</FieldLabel>
            <Select value={customerId} onValueChange={onCustomerChange}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Choose a business" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {customers.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.businessName}
                    </SelectItem>
                  ))}
                </SelectGroup>
                <SelectSeparator />
                <SelectGroup>
                  <SelectItem value={NEW_CUSTOMER}>
                    <Plus /> New customer
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
            <CustomerDialog open={newCustomerOpen} onOpenChange={setNewCustomerOpen} onCreated={onCustomerCreated} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="startOn">Start date</FieldLabel>
              <DatePicker id="startOn" value={startOn} onChange={onStartChange} />
            </Field>
            <Field data-invalid={preview?.ok === false}>
              <div className="flex items-center gap-1.5">
                <FieldLabel htmlFor="endOn">End date</FieldLabel>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button type="button" aria-label="About the end date" className="text-muted-foreground hover:text-foreground">
                      <Info className="size-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-64">
                    Up to 12 months.{termDays !== null && termDays > 0 ? ` ${termDays} days of cover.` : ""} Coverage ends at the start of this day.
                  </TooltipContent>
                </Tooltip>
              </div>
              <DatePicker
                id="endOn"
                value={endOn}
                min={isDate(startOn) ? startOn : undefined}
                max={isDate(startOn) ? addYears(startOn, 1) : undefined}
                onChange={(v) => {
                  setEndTouched(true);
                  setEndOn(v);
                }}
              />
              {preview?.ok === false && <FieldError>{preview.error.message}</FieldError>}
            </Field>
          </div>
        </FieldGroup>

        <div className="space-y-3">
          <p className="text-sm font-medium">Coverage</p>
          <CoverageOption code="gl" checked disabled onToggle={() => {}} />
          {ADD_ONS.map((code) => (
            <CoverageOption
              key={code}
              code={code}
              checked={addOns.includes(code)}
              onToggle={(on) => setAddOns((cur) => (on ? [...cur, code] : cur.filter((c) => c !== code)))}
            />
          ))}
        </div>
      </div>

      <aside className="h-fit space-y-4 rounded-2xl bg-card p-6 lg:sticky lg:top-6">
        <p className="font-heading text-lg font-medium">Premium</p>
        {preview?.ok ? (
          <>
            <ul className="space-y-3 text-sm">
              {preview.value.entries.map((e) => (
                <li key={e.coverageLineId} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1.5">
                    {COVERAGES[e.coverageLineId as CoverageCode].name}
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={`How the ${COVERAGES[e.coverageLineId as CoverageCode].name} premium is calculated`}
                          className="text-muted-foreground hover:text-foreground"
                        >
                          <Info className="size-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent className="max-w-64">{e.explanation.text}</TooltipContent>
                    </Tooltip>
                  </span>
                  <Money cents={e.amountCents} />
                </li>
              ))}
            </ul>
            <div className="flex items-baseline justify-between border-t pt-4">
              <span className="flex items-center gap-1.5 text-sm font-medium">
                Total due
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button type="button" aria-label="When the total is billed" className="text-muted-foreground hover:text-foreground">
                      <Info className="size-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-64">Billed in full when the policy is issued. The customer pays from their portal.</TooltipContent>
                </Tooltip>
              </span>
              <Money cents={preview.value.totalCents} className="font-heading text-2xl font-medium" />
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Pick valid dates to see the premium.</p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button className="w-full" disabled={pending || !preview?.ok || !customerId} onClick={submit}>
          {pending ? "Issuing…" : "Issue policy"}
        </Button>
      </aside>
    </div>
  );
}

function CoverageOption({ code, checked, disabled, onToggle }: { code: CoverageCode; checked: boolean; disabled?: boolean; onToggle: (on: boolean) => void }) {
  const c = COVERAGES[code];
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-4 has-[:disabled]:cursor-default has-data-[state=checked]:border-primary/40 has-data-[state=checked]:bg-primary/5">
      <Checkbox checked={checked} disabled={disabled} onCheckedChange={(v) => onToggle(v === true)} className="mt-0.5" />
      <div className="flex-1 space-y-1">
        <div className="flex items-center justify-between gap-3">
          <span className="font-medium">
            {c.name}
            {code === "gl" && <span className="ml-2 text-xs font-normal text-muted-foreground">Required</span>}
          </span>
          <span className="text-sm tabular-nums text-muted-foreground">{formatUSD(c.annualPremiumCents, { trimZeroCents: true })}/yr</span>
        </div>
        <p className="text-sm text-muted-foreground">{c.description}</p>
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          Limit {c.limitText}
          {c.deductibleCents !== null && <> · Deductible {formatUSD(c.deductibleCents, { trimZeroCents: true })}</>}
          <Tooltip>
            <TooltipTrigger asChild>
              <Info className="size-3.5" />
            </TooltipTrigger>
            <TooltipContent className="max-w-64">
              The limit is the most the policy pays for a claim. The deductible is what the business pays first.
            </TooltipContent>
          </Tooltip>
        </p>
      </div>
    </label>
  );
}
