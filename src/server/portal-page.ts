import { notFound } from "next/navigation";
import { db } from "@/db";
import { requireUser } from "./auth/current-user";
import { getCustomerPortal } from "./services/portal";

/** Loads the signed-in policyholder's own portal data. */
export async function loadOwnPortal() {
  const user = await requireUser("owner");
  if (!user.customerId) notFound();
  const portal = await getCustomerPortal(db, user, user.customerId);
  if (!portal) notFound();
  return portal;
}
