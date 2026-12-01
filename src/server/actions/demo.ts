"use server";

import { eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { customers, policies } from "@/db/schema";
import { DEMO_ORGANIZATION } from "@/lib/demo-accounts";
import { isMember } from "../auth/access";
import { requireUser } from "../auth/current-user";
import { resetDemo } from "../demo/seed-scenario";
import { closeOpenCheckouts } from "../services/checkout";
import { withSeedSupport } from "../stripe/seed-gateway";
import { stripeGateway } from "../stripe/stripe-gateway";

export async function resetDemoAction() {
  const user = await requireUser("broker");
  if (!(await isMember(db, user.userId, DEMO_ORGANIZATION.id))) return resetDemo(db, user); // refused there, with its message
  // Close the demo businesses' open payment pages first: one paid after its row is wiped would charge the card with
  // nothing to book it against. (resetDemo itself refuses while a payment or refund is still in flight.)
  const demo = await db
    .select({ id: policies.id })
    .from(policies)
    .where(inArray(policies.customerId, db.select({ id: customers.id }).from(customers).where(eq(customers.organizationId, DEMO_ORGANIZATION.id))));
  const gateway = withSeedSupport(stripeGateway);
  for (const p of demo) await closeOpenCheckouts(db, gateway, p.id, "the demo was reset").catch((e) => console.error("Couldn't close checkout pages before Reset demo", e));
  const result = await resetDemo(db, user);
  revalidatePath("/", "layout");
  return result;
}
