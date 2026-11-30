import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CoveragePolicyBody } from "@/components/portal/pages";
import { findPolicy } from "@/components/portal/pick-policy";
import { loadPortalForBroker } from "@/server/broker-portal-page";

export const metadata: Metadata = { title: "View as customer" };

export default async function ViewPolicyCoverage({ params }: PageProps<"/broker/customers/[id]/view/coverage/[policyId]">) {
  const { id, policyId } = await params;
  const portal = await loadPortalForBroker(id);
  const view = findPolicy(portal, policyId);
  if (!view) notFound();
  return <CoveragePolicyBody view={view} policyCount={portal.policies.length} basePath={`/broker/customers/${id}/view`} readOnly inlineBreadcrumb />;
}
