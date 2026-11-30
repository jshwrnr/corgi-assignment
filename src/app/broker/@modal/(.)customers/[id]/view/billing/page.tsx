import { BillingListBody } from "@/components/portal/pages";
import { loadPortalForBroker } from "@/server/broker-portal-page";

export default async function ModalBillingBody({ params }: PageProps<"/broker/customers/[id]/view/billing">) {
  const { id } = await params;
  const portal = await loadPortalForBroker(id);
  return <BillingListBody portal={portal} basePath={`/broker/customers/${id}/view`} readOnly replaceNav />;
}
