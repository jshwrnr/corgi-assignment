import { and, eq } from "drizzle-orm";
import { users } from "@/db/schema";
import type { DbOrTx } from "../db-types";
import { isCustomerMember, isMember } from "./access";
import type { SessionUser } from "./session";

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * A signed cookie can outlive what it says (e.g. after Reset demo). Check the user still exists as signed, and that
 * they still belong to what they're working in: a broker's organization, a policyholder's business.
 */
export async function sessionStillValid(db: DbOrTx, s: SessionUser): Promise<boolean> {
  if (!UUID.test(s.userId)) return false;
  const [u] = await db.select({ id: users.id, role: users.role }).from(users).where(and(eq(users.id, s.userId), eq(users.email, s.email))).limit(1);
  if (!u || u.role !== s.role) return false;
  if (s.role === "owner") return s.organizationId === null && !!s.customerId && UUID.test(s.customerId) && (await isCustomerMember(db, s.userId, s.customerId));
  if (s.customerId !== null) return false;
  return !!s.organizationId && UUID.test(s.organizationId) && (await isMember(db, s.userId, s.organizationId));
}
