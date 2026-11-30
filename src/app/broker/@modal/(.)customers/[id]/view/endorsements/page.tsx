import { EndorsementsBody } from "@/components/portal/pages";
import { loadPortalForBroker } from "@/server/broker-portal-page";

export default async function ModalEndorsementsBody({ params }: PageProps<"/broker/customers/[id]/view/endorsements">) {
  const { id } = await params;
  const portal = await loadPortalForBroker(id);
  return <EndorsementsBody portal={portal} basePath={`/broker/customers/${id}/view`} replaceNav />;
}
