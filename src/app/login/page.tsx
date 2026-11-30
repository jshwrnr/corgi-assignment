import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BROKERAGE_NAME, DEMO_ACCOUNTS, DEMO_CUSTOMERS } from "@/lib/demo-accounts";
import { getSessionUser } from "@/server/auth/current-user";
import { homeFor } from "@/server/auth/home";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

const [BROKER, OWNER] = DEMO_ACCOUNTS;

/** What each seeded login is set up to show, so a reviewer can pick the right one. */
const OWNER_HINTS: Record<(typeof DEMO_CUSTOMERS)[number]["key"], string> = {
  maple: "The debrief: paid policy and a paid Cyber add-on",
  brightside: "Card declined, $1,800.00 due",
  harbor: "Cancelled, unearned premium refunded",
};

const DEMO_LOGINS = [
  { role: "Broker", name: `${BROKER.name} · ${BROKERAGE_NAME}`, hint: "Issue, change, correct and cancel policies", email: BROKER.email, password: BROKER.password },
  ...DEMO_CUSTOMERS.map((c) => ({
    role: "Policyholder",
    name: `${c.contactName} · ${c.businessName}`,
    hint: OWNER_HINTS[c.key],
    email: c.email,
    password: OWNER.password,
  })),
];

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) redirect(homeFor(user));

  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-sm font-semibold text-primary-foreground">P</div>
          <span className="text-lg font-semibold tracking-tight">Policyline</span>
        </div>
        <div className="rounded-xl bg-card p-8 ring-1 ring-foreground/10">
          <h1 className="page-title">
            Welcome back
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">Log in to manage policies or check your coverage and billing.</p>
          <LoginForm accounts={DEMO_LOGINS} />
        </div>
      </div>
    </main>
  );
}
