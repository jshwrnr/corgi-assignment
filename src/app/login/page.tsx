import { Dog } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { getSessionUser } from "@/server/auth/current-user";
import { homeFor } from "@/server/auth/home";
import { listDemoLogins } from "@/server/demo/demo-logins";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) redirect(homeFor(user));
  const demoLogins = await listDemoLogins(db);

  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Dog className="size-5" aria-hidden />
          </div>
          <span className="text-lg font-semibold tracking-tight">Corgi Assignment</span>
        </div>
        <div className="rounded-xl bg-card p-8 ring-1 ring-foreground/10">
          <h1 className="page-title">
            Welcome back
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">Log in to manage policies or check your coverage and billing.</p>
          <LoginForm accounts={demoLogins} />
        </div>
      </div>
    </main>
  );
}
