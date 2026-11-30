import { BillingBody } from "@/components/portal/pages";
import { loadPortalForBroker } from "@/server/broker-portal-page";

export default async function ModalBillingBody({ params, searchParams }: PageProps<"/broker/customers/[id]/view/billing">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const portal = await loadPortalForBroker(id);
  return <BillingBody portal={portal} policyParam={sp.policy} basePath={`/broker/customers/${id}/view`} readOnly replaceNav />;
}
