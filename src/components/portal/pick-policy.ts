import type { CustomerPortal } from "@/server/services/portal";

/** The policy a portal page shows: `?policy=` if it belongs to this customer, else the newest. */
export function pickPolicy(portal: CustomerPortal, policyParam: string | string[] | undefined) {
  const wanted = typeof policyParam === "string" ? policyParam : undefined;
  return portal.policies.find((p) => p.snapshot.id === wanted) ?? portal.policies[0] ?? null;
}

/** Where "Exit" in "View as customer" takes the broker: the policy they were looking at, else the customers list. */
export function exitHrefFor(portal: CustomerPortal, policyParam: string | string[] | undefined): string {
  const policy = pickPolicy(portal, policyParam);
  return policy ? `/broker/policies/${policy.snapshot.id}` : "/broker/customers";
}

/** The policy behind a `/coverage/[policyId]` or `/billing/[policyId]` page, or null if it isn't this customer's. */
export function findPolicy(portal: CustomerPortal, policyId: string) {
  return portal.policies.find((p) => p.snapshot.id === policyId) ?? null;
}

/**
 * With exactly one policy, Coverage and Billing *are* that policy's page: where the section's list
 * (`/coverage`, `/billing`) should send the customer, else null. Keeps Stripe's `?checkout=` status.
 */
export function singlePolicyRedirect(portal: CustomerPortal, sectionHref: string, checkout?: string | string[]) {
  const [only, ...rest] = portal.policies;
  if (!only || rest.length > 0) return null;
  const query = typeof checkout === "string" ? `?checkout=${encodeURIComponent(checkout)}` : "";
  return `${sectionHref}/${only.snapshot.id}${query}`;
}
