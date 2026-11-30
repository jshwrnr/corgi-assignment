import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { customers, policies } from "@/db/schema";
import type { SessionUser } from "../auth/session";
import type { DbOrTx } from "../db-types";
import { getPolicyView, type PolicyView } from "./policy-view";

export interface CustomerPortal {
  customer: { id: string; businessName: string; contactName: string; email: string };
  policies: PolicyView[];
}

/** Everything the policyholder screens show. Owners only see their own business; brokers can open any ("View as customer"). */
export async function getCustomerPortal(db: DbOrTx, viewer: SessionUser, customerId: string): Promise<CustomerPortal | null> {
  if (!z.uuid().safeParse(customerId).success) return null;
  if (viewer.role === "owner" && viewer.customerId !== customerId) return null;
  const [customer] = await db
    .select({ id: customers.id, businessName: customers.businessName, contactName: customers.contactName, email: customers.email })
    .from(customers)
    .where(eq(customers.id, customerId))
    .limit(1);
  if (!customer) return null;
  const ids = await db.select({ id: policies.id }).from(policies).where(eq(policies.customerId, customerId)).orderBy(desc(policies.startOn), desc(policies.createdAt));
  const views = await Promise.all(ids.map((p) => getPolicyView(db, viewer, p.id)));
  return { customer, policies: views.filter((v): v is PolicyView => v !== null) };
}
