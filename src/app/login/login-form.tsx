"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { loginAction } from "@/server/auth/actions";

const schema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});
type Values = z.infer<typeof schema>;

export function LoginForm({ accounts }: { accounts: { label: string; email: string; password: string }[] }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const res = await loginAction(values);
      if (res?.error) setServerError(res.error);
    });
  });

  const fill = (a: { email: string; password: string }) => {
    form.setValue("email", a.email, { shouldValidate: true });
    form.setValue("password", a.password, { shouldValidate: true });
    setServerError(null);
  };

  const { errors } = form.formState;

  return (
    <>
      <form onSubmit={onSubmit} className="mt-6" noValidate>
        <FieldGroup>
          <Field data-invalid={!!errors.email}>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...form.register("email")} />
            <FieldError>{errors.email?.message}</FieldError>
          </Field>
          <Field data-invalid={!!errors.password}>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <Input id="password" type="password" autoComplete="current-password" aria-invalid={!!errors.password} {...form.register("password")} />
            <FieldError>{errors.password?.message}</FieldError>
          </Field>
          {serverError && (
            <p role="alert" className="text-sm text-destructive">
              {serverError}
            </p>
          )}
          <Button type="submit" size="lg" disabled={pending} className="w-full">
            {pending ? "Logging in…" : "Log in"}
          </Button>
        </FieldGroup>
      </form>

      <div className="mt-6 rounded-xl bg-muted p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Demo accounts</p>
        <ul className="mt-2 space-y-2">
          {accounts.map((a) => (
            <li key={a.email} className="flex items-center justify-between gap-3 text-sm">
              <div className="min-w-0">
                <p className="font-medium">{a.label}</p>
                <p className="truncate text-muted-foreground">
                  {a.email} · <span className="font-mono text-xs">{a.password}</span>
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => fill(a)}>
                Use
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
