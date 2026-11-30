import type { Metadata } from "next";
import { BillingListBody } from "@/components/portal/pages";
import { loadPortalForBroker } from "@/server/broker-portal-page";

export const metadata: Metadata = { title: "View as customer" };

export default async function ViewBilling({ params }: PageProps<"/broker/customers/[id]/view/billing">) {
  const { id } = await params;
  const portal = await loadPortalForBroker(id);
  return <BillingListBody portal={portal} basePath={`/broker/customers/${id}/view`} readOnly />;
}
