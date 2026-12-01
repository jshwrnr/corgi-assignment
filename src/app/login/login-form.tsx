"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRef, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ChevronRight } from "lucide-react";
import { initials } from "@/components/organization-logo";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { loginAction } from "@/server/auth/actions";

const schema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});
type Values = z.infer<typeof schema>;

/** `name`: the person you log in as (their avatar is shown); `organization`: the brokerage or business they work in. */
export type DemoLogin = { role: string; name: string; organization: string; email: string; password: string };

export function LoginForm({ accounts }: { accounts: DemoLogin[] }) {
  const [demoOpen, setDemoOpen] = useState(false);
  /** Set when a demo account is picked: log in once the modal has finished closing, so the user sees it close first. */
  const loginAfterClose = useRef(false);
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

  const fill = (a: DemoLogin) => {
    form.setValue("email", a.email, { shouldValidate: true });
    form.setValue("password", a.password, { shouldValidate: true });
    setServerError(null);
    loginAfterClose.current = true;
    setDemoOpen(false);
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

      <div className="mt-6 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        or
        <span className="h-px flex-1 bg-border" />
      </div>
      <Button type="button" variant="outline" size="lg" className="mt-6 w-full" disabled={pending} onClick={() => setDemoOpen(true)}>
        Choose demo account
      </Button>

      <Dialog open={demoOpen} onOpenChange={setDemoOpen}>
        <DialogContent
          className="sm:max-w-md"
          // Radix calls this after the close animation, once the modal is gone: start the login then.
          onCloseAutoFocus={(e) => {
            if (!loginAfterClose.current) return;
            loginAfterClose.current = false;
            e.preventDefault();
            void onSubmit();
          }}
        >
          <DialogHeader>
            <DialogTitle>Choose a demo account</DialogTitle>
            <DialogDescription>We&apos;ll fill in the email and password and log you in. All customers are fictional.</DialogDescription>
          </DialogHeader>
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
            {accounts.map((a) => (
              <li key={a.email}>
                <button
                  type="button"
                  onClick={() => fill(a)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50"
                >
                  <Avatar>
                    <AvatarFallback className="bg-sidebar-accent text-xs font-semibold text-sidebar-accent-foreground">{initials(a.name)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{a.role}</p>
                    <p className="truncate text-sm font-medium">
                      {a.name} ({a.organization})
                    </p>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
