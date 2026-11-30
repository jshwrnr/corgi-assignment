import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { customers, policies } from "@/db/schema";
import { canSeeCustomer } from "../auth/access";
import type { SessionUser } from "../auth/session";
import type { DbOrTx } from "../db-types";
import { getPolicyView, type PolicyView } from "./policy-view";

export interface CustomerPortal {
  customer: { id: string; businessName: string; contactName: string; email: string };
  policies: PolicyView[];
}

/** Everything the policyholder screens show. Owners only see their own business; brokers can open their organization's ("View as customer"). */
export async function getCustomerPortal(db: DbOrTx, viewer: SessionUser, customerId: string): Promise<CustomerPortal | null> {
  if (!z.uuid().safeParse(customerId).success) return null;
  const [row] = await db
    .select({ id: customers.id, organizationId: customers.organizationId, businessName: customers.businessName, contactName: customers.contactName, email: customers.email })
    .from(customers)
    .where(eq(customers.id, customerId))
    .limit(1);
  if (!row || !canSeeCustomer(viewer, row)) return null;
  const customer = { id: row.id, businessName: row.businessName, contactName: row.contactName, email: row.email };
  const ids = await db.select({ id: policies.id }).from(policies).where(eq(policies.customerId, customerId)).orderBy(desc(policies.startOn), desc(policies.createdAt));
  const views = await Promise.all(ids.map((p) => getPolicyView(db, viewer, p.id)));
  return { customer, policies: views.filter((v): v is PolicyView => v !== null) };
}
