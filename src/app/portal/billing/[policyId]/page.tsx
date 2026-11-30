import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BillingPolicyBody } from "@/components/portal/pages";
import { findPolicy } from "@/components/portal/pick-policy";
import { loadOwnPortal } from "@/server/portal-page";

export const metadata: Metadata = { title: "Billing" };

export default async function PolicyBillingPage({ params }: PageProps<"/portal/billing/[policyId]">) {
  const [portal, { policyId }] = await Promise.all([loadOwnPortal(), params]);
  const view = findPolicy(portal, policyId);
  if (!view) notFound();
  return <BillingPolicyBody view={view} policyCount={portal.policies.length} basePath="/portal" />;
}
