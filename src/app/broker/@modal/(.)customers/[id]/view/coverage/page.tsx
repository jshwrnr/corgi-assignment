import { CoverageBody } from "@/components/portal/pages";
import { loadPortalForBroker } from "@/server/broker-portal-page";

export default async function ModalCoverageBody({ params, searchParams }: PageProps<"/broker/customers/[id]/view/coverage">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const portal = await loadPortalForBroker(id);
  return <CoverageBody portal={portal} policyParam={sp.policy} basePath={`/broker/customers/${id}/view`} readOnly replaceNav />;
}
