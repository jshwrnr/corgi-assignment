import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import { getSessionUser } from "@/server/auth/current-user";
import { homeFor } from "@/server/auth/home";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) redirect(homeFor(user));

  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-sm font-semibold text-primary-foreground">P</div>
          <span className="font-heading text-lg font-medium">Policyline</span>
        </div>
        <div className="rounded-2xl bg-card p-8">
          <h1 className="page-title">
            Welcome <span className="text-primary">back.</span>
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">Log in to manage policies or check your coverage and billing.</p>
          <LoginForm accounts={DEMO_ACCOUNTS.map(({ label, email, password }) => ({ label, email, password }))} />
        </div>
      </div>
    </main>
  );
}
