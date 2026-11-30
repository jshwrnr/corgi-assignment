import { and, eq } from "drizzle-orm";
import { customerMembers, customers, organizationMembers, policies } from "@/db/schema";
import type { DbOrTx } from "../db-types";
import type { SessionUser } from "./session";

/**
 * Who can see what. A policyholder sees only the business they're working in (their session's `customerId`, which
 * must be one they belong to); a broker sees only the customers of the
 * organization they're working in (their session's `organizationId`, which must be one they belong to).
 */
export function canSeeCustomer(viewer: SessionUser, customer: { id: string; organizationId: string }): boolean {
  if (viewer.role === "owner") return viewer.customerId === customer.id;
  return viewer.organizationId !== null && viewer.organizationId === customer.organizationId;
}

/** `canSeeCustomer` for the customer a policy belongs to. False when the policy doesn't exist. */
export async function canSeePolicy(db: DbOrTx, viewer: SessionUser, policyId: string): Promise<boolean> {
  const [owner] = await db
    .select({ id: customers.id, organizationId: customers.organizationId })
    .from(policies)
    .innerJoin(customers, eq(customers.id, policies.customerId))
    .where(eq(policies.id, policyId))
    .limit(1);
  return !!owner && canSeeCustomer(viewer, owner);
}

export async function isMember(db: DbOrTx, userId: string, organizationId: string): Promise<boolean> {
  const [row] = await db
    .select({ userId: organizationMembers.userId })
    .from(organizationMembers)
    .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.organizationId, organizationId)))
    .limit(1);
  return !!row;
}

/** Whether a policyholder belongs to a business (and so may work in it). */
export async function isCustomerMember(db: DbOrTx, userId: string, customerId: string): Promise<boolean> {
  const [row] = await db
    .select({ userId: customerMembers.userId })
    .from(customerMembers)
    .where(and(eq(customerMembers.userId, userId), eq(customerMembers.customerId, customerId)))
    .limit(1);
  return !!row;
}
