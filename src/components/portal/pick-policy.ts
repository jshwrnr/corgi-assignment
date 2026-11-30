import type { CustomerPortal } from "@/server/services/portal";

/** The policy a portal page shows: `?policy=` if it belongs to this customer, else the newest. */
export function pickPolicy(portal: CustomerPortal, policyParam: string | string[] | undefined) {
  const wanted = typeof policyParam === "string" ? policyParam : undefined;
  return portal.policies.find((p) => p.snapshot.id === wanted) ?? portal.policies[0] ?? null;
}
