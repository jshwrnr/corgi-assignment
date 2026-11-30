import { and, eq, inArray } from "drizzle-orm";
import { organizations, users } from "@/db/schema";
import { formatUSD } from "@/domain/money";
import { DEMO_ACCOUNTS, DEMO_CUSTOMERS, DEMO_ORGANIZATION } from "@/lib/demo-accounts";
import type { AppDb } from "../db-types";
import { listPolicies } from "../services/policies";

export interface DemoLogin {
  role: string;
  name: string;
  hint: string;
  email: string;
  password: string;
}

const [BROKER, OWNER] = DEMO_ACCOUNTS;

/** "1 active policy · $1,800.00 due", from the business's policies as they stand now. */
function describe(rows: { status: "active" | "cancelled"; balance: { amountDueCents: number; creditCents: number } }[]): string {
  if (rows.length === 0) return "No policies yet";
  const active = rows.filter((r) => r.status === "active").length;
  const cancelled = rows.length - active;
  const parts = [active && `${active} active`, cancelled && `${cancelled} cancelled`].filter(Boolean).join(", ");
  const due = rows.reduce((s, r) => s + r.balance.amountDueCents, 0);
  const credit = rows.reduce((s, r) => s + r.balance.creditCents, 0);
  const money = due > 0 ? `${formatUSD(due)} due` : credit > 0 ? `${formatUSD(credit)} credit` : "nothing due";
  return `${parts} ${rows.length === 1 ? "policy" : "policies"} · ${money}`;
}

/**
 * The login page's quick-fill accounts, described from the database so the hints stay true after brokers
 * change things. A seeded business that no longer exists isn't offered.
 */
export async function listDemoLogins(db: AppDb): Promise<DemoLogin[]> {
  const [org] = await db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, DEMO_ORGANIZATION.id)).limit(1);
  const owners = await db
    .select()
    .from(users)
    .where(and(eq(users.role, "owner"), inArray(users.email, DEMO_CUSTOMERS.map((c) => c.email))));

  const logins: DemoLogin[] = [
    { role: "Broker", name: `${BROKER.name} · ${org?.name ?? DEMO_ORGANIZATION.name}`, hint: "Issue, change, correct and cancel policies", email: BROKER.email, password: BROKER.password },
  ];
  for (const c of DEMO_CUSTOMERS) {
    const u = owners.find((o) => o.email === c.email);
    if (!u?.customerId) continue;
    const rows = await listPolicies(db, { userId: u.id, role: "owner", customerId: u.customerId, organizationId: null, name: u.name, email: u.email });
    const status = describe(rows);
    logins.push({
      role: "Policyholder",
      name: `${c.contactName} · ${c.businessName}`,
      hint: c.key === "maple" ? `The debrief scenario · ${status}` : status,
      email: c.email,
      password: OWNER.password,
    });
  }
  return logins;
}
