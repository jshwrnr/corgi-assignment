import type { Metadata } from "next";
import { EndorsementsBody } from "@/components/portal/pages";
import { loadPortalForBroker } from "@/server/broker-portal-page";

export const metadata: Metadata = { title: "View as customer" };

export default async function ViewEndorsements({ params, searchParams }: PageProps<"/broker/customers/[id]/view/endorsements">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const portal = await loadPortalForBroker(id);
  return <EndorsementsBody portal={portal} policyParam={sp.policy} basePath={`/broker/customers/${id}/view`} />;
}
