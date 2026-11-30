import { notFound } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import { requireUser } from "./auth/current-user";
import { getCustomerPortal } from "./services/portal";

/** Loads the signed-in policyholder's own portal data (deduplicated per request: the page and the header breadcrumb share it). */
export const loadOwnPortal = cache(async () => {
  const user = await requireUser("owner");
  if (!user.customerId) notFound();
  const portal = await getCustomerPortal(db, user, user.customerId);
  if (!portal) notFound();
  return portal;
});
