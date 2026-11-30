// Test-only: mark a policy cancelled without posting credits (to exercise guards).
import { eq } from "drizzle-orm";
import { policies } from "@/db/schema";
import type { AppDb } from "../db-types";

export async function cancelPolicyForTest(db: AppDb, policyId: string) {
  await db.update(policies).set({ status: "cancelled", cancelledOn: "2027-01-01" }).where(eq(policies.id, policyId));
}
