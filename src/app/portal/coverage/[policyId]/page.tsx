import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CoveragePolicyBody } from "@/components/portal/pages";
import { findPolicy } from "@/components/portal/pick-policy";
import { loadOwnPortal } from "@/server/portal-page";

export const metadata: Metadata = { title: "Coverage" };

export default async function PolicyCoveragePage({ params }: PageProps<"/portal/coverage/[policyId]">) {
  const [portal, { policyId }] = await Promise.all([loadOwnPortal(), params]);
  const view = findPolicy(portal, policyId);
  if (!view) notFound();
  return <CoveragePolicyBody view={view} policyCount={portal.policies.length} basePath="/portal" />;
}
