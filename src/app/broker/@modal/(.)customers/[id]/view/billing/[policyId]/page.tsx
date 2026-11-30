import { notFound } from "next/navigation";
import { BillingPolicyBody } from "@/components/portal/pages";
import { findPolicy } from "@/components/portal/pick-policy";
import { loadPortalForBroker } from "@/server/broker-portal-page";

export default async function ModalPolicyBillingBody({ params }: PageProps<"/broker/customers/[id]/view/billing/[policyId]">) {
  const { id, policyId } = await params;
  const view = findPolicy(await loadPortalForBroker(id), policyId);
  if (!view) notFound();
  return <BillingPolicyBody view={view} basePath={`/broker/customers/${id}/view`} readOnly replaceNav inlineBreadcrumb />;
}
