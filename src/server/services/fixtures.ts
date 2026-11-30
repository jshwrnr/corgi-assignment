// Test-only helpers for service tests.
import type { SessionUser } from "../auth/session";
import type { AppDb } from "../db-types";
import { createCustomer } from "./customers";

export async function addCustomer(db: AppDb, broker: SessionUser, name = "Brightside Coffee Co.") {
  const slug = name.toLowerCase().replace(/[^a-z]+/g, "");
  const r = await createCustomer(db, broker, { businessName: name, contactName: "Ava Chen", email: `${slug}@test.test`, idempotencyKey: crypto.randomUUID() });
  if (!r.ok) throw new Error(r.error.code);
  return r.value.customerId;
}

export const ownerOf = (broker: SessionUser, customerId: string): SessionUser => ({ ...broker, role: "owner", customerId, organizationId: null });
