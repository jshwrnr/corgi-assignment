import { redirect } from "next/navigation";
import { CoverageListBody } from "@/components/portal/pages";
import { singlePolicyRedirect } from "@/components/portal/pick-policy";
import { loadPortalForBroker } from "@/server/broker-portal-page";

export default async function ModalCoverageBody({ params }: PageProps<"/broker/customers/[id]/view/coverage">) {
  const { id } = await params;
  const portal = await loadPortalForBroker(id);
  const single = singlePolicyRedirect(portal, `/broker/customers/${id}/view/coverage`);
  if (single) redirect(single);
  return <CoverageListBody portal={portal} basePath={`/broker/customers/${id}/view`} replaceNav />;
}
