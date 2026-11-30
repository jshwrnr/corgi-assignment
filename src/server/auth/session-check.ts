import { and, eq } from "drizzle-orm";
import { users } from "@/db/schema";
import type { DbOrTx } from "../db-types";
import type { SessionUser } from "./session";

/** A signed cookie can outlive its user (e.g. after Reset demo). Check the user still exists as signed. */
export async function sessionStillValid(db: DbOrTx, s: SessionUser): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(s.userId)) return false;
  const [u] = await db.select({ id: users.id, role: users.role, customerId: users.customerId }).from(users).where(and(eq(users.id, s.userId), eq(users.email, s.email))).limit(1);
  return !!u && u.role === s.role && (u.customerId ?? null) === (s.customerId ?? null);
}
