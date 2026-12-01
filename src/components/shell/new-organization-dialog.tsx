"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { UNKNOWN_SAVE_ERROR } from "@/lib/dialog-errors";
import { createOrganizationAction } from "@/server/actions/organizations";

const schema = z.object({
  name: z.string().trim().min(2, "Enter the organization's name.").max(80, "Keep the name under 80 characters."),
});
type Values = z.infer<typeof schema>;

type Who = "broker" | "owner";

/** Where each role starts in a new organization (it's empty), and how the dialog describes one. */
const FOR: Record<Who, { landOn: string; description: string; placeholder: string }> = {
  broker: { landOn: "/broker/customers", description: "A separate workspace with its own people, policies and billing.", placeholder: "Northwind Brokers" },
  owner: {
    landOn: "/portal/coverage",
    description: "Another business of yours, with its own policies and billing. Your broker sees it and can insure it.",
    placeholder: "e.g. Second Street Café",
  },
};

/** Controlled dialog for creating an organization (a policyholder's: a business), opened from the organization switcher. */
export function NewOrganizationDialog({ open, onOpenChange, who }: { open: boolean; onOpenChange: (open: boolean) => void; who: Who }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {/* Mounted only while open, so each opening gets a blank form and a fresh idempotency key. */}
        <NewOrganizationForm who={who} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function NewOrganizationForm({ who, onClose: close }: { who: Who; onClose: () => void }) {
  const router = useRouter();
  const [key] = useIdempotencyKey();
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: "" } });
  const { errors } = form.formState;

  // Creating it also moves the session into it; it's empty, so start on the page that says what to do next.
  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      try {
        const res = await createOrganizationAction({ name: values.name, idempotencyKey: key });
        if (!res.ok) return setServerError(res.error.message);
        close();
        toast.success(`${res.value.name} created. You're working in it now.`);
        router.push(FOR[who].landOn);
        router.refresh();
      } catch {
        setServerError(UNKNOWN_SAVE_ERROR);
      }
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <DialogHeader>
        <DialogTitle>New organization</DialogTitle>
        <DialogDescription>{FOR[who].description}</DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="organizationName">Organization name</FieldLabel>
          <Input id="organizationName" placeholder={FOR[who].placeholder} autoFocus aria-invalid={!!errors.name} {...form.register("name")} />
          <FieldError>{errors.name?.message}</FieldError>
        </Field>
      </FieldGroup>
      {serverError && (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={close} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Creating…" : "Create organization"}
        </Button>
      </DialogFooter>
    </form>
  );
}
