"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Copy, Info, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { createCustomerAction } from "@/server/actions/customers";
import { UNKNOWN_SAVE_ERROR } from "@/lib/dialog-errors";

const schema = z.object({
  businessName: z.string().trim().min(2, "Enter the business name."),
  contactName: z.string().trim().min(2, "Enter the contact's name."),
  email: z.email("Enter a valid email address."),
});
type Values = z.infer<typeof schema>;

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-muted px-4 py-3">
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate font-mono text-sm">{value}</p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Copy ${label.toLowerCase()}`}
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? <Check /> : <Copy />}
      </Button>
    </div>
  );
}

export type NewCustomer = { id: string; businessName: string };

/** "New customer" button that opens the dialog. Used on the Customers page. */
export function AddCustomerDialog() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="white" onClick={() => setOpen(true)}>
        <Plus /> New customer
      </Button>
      <CustomerDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

/** Controlled dialog for creating a customer. `onCreated` fires as soon as the customer exists. */
export function CustomerDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (open: boolean) => void; onCreated?: (customer: NewCustomer) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {/* Mounted only while open, so each opening gets a blank form and a fresh idempotency key. */}
        <CustomerForm onClose={() => onOpenChange(false)} onCreated={onCreated} />
      </DialogContent>
    </Dialog>
  );
}

function CustomerForm({ onClose: close, onCreated }: { onClose: () => void; onCreated?: (customer: NewCustomer) => void }) {
  const [created, setCreated] = useState<{ businessName: string; email: string; password: string } | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [key] = useIdempotencyKey();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { businessName: "", contactName: "", email: "" } });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      let res: Awaited<ReturnType<typeof createCustomerAction>>;
      try {
        res = await createCustomerAction({ ...values, idempotencyKey: key });
      } catch {
        return setServerError(UNKNOWN_SAVE_ERROR);
      }
      if (!res.ok) return setServerError(res.error.message);
      onCreated?.({ id: res.value.customerId, businessName: values.businessName });
      if (res.value.login.password) {
        setCreated({ businessName: values.businessName, email: res.value.login.email, password: res.value.login.password });
      } else {
        close();
      }
      toast.success(`${values.businessName} added.`);
    });
  });

  return created ? (
    <>
      <DialogHeader>
        <DialogTitle>Share these login details</DialogTitle>
        <DialogDescription>{created.businessName} can now log in to see their coverage and pay. This password is shown once.</DialogDescription>
      </DialogHeader>
      <div className="space-y-2">
        <CopyRow label="Email" value={created.email} />
        <CopyRow label="Password" value={created.password} />
      </div>
      <p className="text-xs text-muted-foreground">In a real portal we'd email an invite instead.</p>
      <DialogFooter>
        <Button onClick={close}>Done</Button>
      </DialogFooter>
    </>
  ) : (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <DialogHeader>
        <DialogTitle>New customer</DialogTitle>
        <DialogDescription>The business you're insuring. We'll create a login for their contact.</DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field data-invalid={!!errors.businessName}>
          <FieldLabel htmlFor="businessName">Business name</FieldLabel>
          <Input id="businessName" placeholder="Brightside Coffee Co." aria-invalid={!!errors.businessName} {...form.register("businessName")} />
          <FieldError>{errors.businessName?.message}</FieldError>
        </Field>
        <Field data-invalid={!!errors.contactName}>
          <FieldLabel htmlFor="contactName">Contact name</FieldLabel>
          <Input id="contactName" placeholder="Ava Chen" aria-invalid={!!errors.contactName} {...form.register("contactName")} />
          <FieldError>{errors.contactName?.message}</FieldError>
        </Field>
        <Field data-invalid={!!errors.email}>
          <div className="flex items-center gap-1.5">
            <FieldLabel htmlFor="email">Contact email</FieldLabel>
            <Tooltip>
              <TooltipTrigger asChild>
                <button type="button" aria-label="About the contact email" className="text-muted-foreground hover:text-foreground">
                  <Info className="size-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>They'll use this email to log in.</TooltipContent>
            </Tooltip>
          </div>
          <Input id="email" type="email" placeholder="ava@brightside.test" aria-invalid={!!errors.email} {...form.register("email")} />
          <FieldError>{errors.email?.message}</FieldError>
        </Field>
      </FieldGroup>
      {serverError && (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={close}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Creating…" : "Create customer"}
        </Button>
      </DialogFooter>
    </form>
  );
}
