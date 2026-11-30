import type { Metadata } from "next";
import { BillingBody } from "@/components/portal/pages";
import { loadOwnPortal } from "@/server/portal-page";

export const metadata: Metadata = { title: "Billing" };

export default async function BillingPage({ searchParams }: PageProps<"/portal/billing">) {
  const [portal, params] = await Promise.all([loadOwnPortal(), searchParams]);
  return <BillingBody portal={portal} policyParam={params.policy} basePath="/portal" />;
}
