import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BillingListBody } from "@/components/portal/pages";
import { singlePolicyRedirect } from "@/components/portal/pick-policy";
import { loadPortalForBroker } from "@/server/broker-portal-page";

export const metadata: Metadata = { title: "View as customer" };

export default async function ViewBilling({ params }: PageProps<"/broker/customers/[id]/view/billing">) {
  const { id } = await params;
  const portal = await loadPortalForBroker(id);
  const single = singlePolicyRedirect(portal, `/broker/customers/${id}/view/billing`);
  if (single) redirect(single);
  return <BillingListBody portal={portal} basePath={`/broker/customers/${id}/view`} readOnly />;
}
