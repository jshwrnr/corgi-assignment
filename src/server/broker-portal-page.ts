import { notFound } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import { requireUser } from "./auth/current-user";
import { getCustomerPortal } from "./services/portal";

/** "View as customer": the broker loads a customer's portal data (deduplicated per request). */
export const loadPortalForBroker = cache(async (customerId: string) => {
  const user = await requireUser("broker");
  const portal = await getCustomerPortal(db, user, customerId);
  if (!portal) notFound();
  return portal;
});
