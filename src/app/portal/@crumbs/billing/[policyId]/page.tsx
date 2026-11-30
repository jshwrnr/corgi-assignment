import { BillingBreadcrumb } from "@/components/portal/billing-breadcrumb";
import { findPolicy } from "@/components/portal/pick-policy";
import { loadOwnPortal } from "@/server/portal-page";

/** Header breadcrumb on a policy's billing page. */
export default async function PolicyBillingCrumbs({ params }: PageProps<"/portal/billing/[policyId]">) {
  const [portal, { policyId }] = await Promise.all([loadOwnPortal(), params]);
  const view = findPolicy(portal, policyId);
  return view ? <BillingBreadcrumb billingHref="/portal/billing" policyNumber={view.policyNumber} /> : null;
}
