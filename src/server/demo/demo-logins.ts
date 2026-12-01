import { and, eq, inArray } from "drizzle-orm";
import { organizations, users } from "@/db/schema";
import { DEMO_ACCOUNTS, DEMO_CUSTOMERS, DEMO_ORGANIZATION } from "@/lib/demo-accounts";
import type { AppDb } from "../db-types";

export interface DemoLogin {
  role: string;
  /** The person you log in as. */
  name: string;
  /** The brokerage (broker) or business (policyholder) the account works in. */
  organization: string;
  email: string;
  password: string;
}

const [BROKER, OWNER] = DEMO_ACCOUNTS;

/** The login page's quick-fill accounts. A seeded business that no longer exists isn't offered. */
export async function listDemoLogins(db: AppDb): Promise<DemoLogin[]> {
  const [org] = await db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, DEMO_ORGANIZATION.id)).limit(1);
  const owners = await db
    .select()
    .from(users)
    .where(and(eq(users.role, "owner"), inArray(users.email, DEMO_CUSTOMERS.map((c) => c.email))));

  const orgName = org?.name ?? DEMO_ORGANIZATION.name;
  const logins: DemoLogin[] = [
    { role: "Broker", name: BROKER.name, organization: orgName, email: BROKER.email, password: BROKER.password },
  ];
  for (const c of DEMO_CUSTOMERS) {
    const u = owners.find((o) => o.email === c.email);
    if (!u?.customerId) continue;
    logins.push({ role: "Policyholder", name: c.contactName, organization: c.businessName, email: c.email, password: OWNER.password });
  }
  return logins;
}
