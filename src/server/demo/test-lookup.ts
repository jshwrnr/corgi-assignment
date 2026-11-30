// Test-only helper: a customer's portal by owner email.
import { eq } from "drizzle-orm";
import { users } from "@/db/schema";
import type { AppDb } from "../db-types";
import { getCustomerPortal } from "../services/portal";

export async function getPortalByEmail(db: AppDb, email: string) {
  const [u] = await db.select().from(users).where(eq(users.email, email));
  if (!u?.customerId) throw new Error(`no owner ${email}`);
  const portal = await getCustomerPortal(db, { userId: u.id, role: "owner", customerId: u.customerId, organizationId: null, name: u.name, email: u.email }, u.customerId);
  if (!portal) throw new Error("no portal");
  return portal;
}
