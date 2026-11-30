import { EndorsementsBody } from "@/components/portal/pages";
import { loadPortalForBroker } from "@/server/broker-portal-page";

export default async function ModalEndorsementsBody({ params, searchParams }: PageProps<"/broker/customers/[id]/view/endorsements">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const portal = await loadPortalForBroker(id);
  return <EndorsementsBody portal={portal} policyParam={sp.policy} basePath={`/broker/customers/${id}/view`} replaceNav />;
}
