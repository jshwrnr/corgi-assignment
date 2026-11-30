import type { Metadata } from "next";
import { EndorsementsBody } from "@/components/portal/pages";
import { loadPortalForBroker } from "@/server/broker-portal-page";

export const metadata: Metadata = { title: "View as customer" };

export default async function ViewEndorsements({ params }: PageProps<"/broker/customers/[id]/view/endorsements">) {
  const { id } = await params;
  const portal = await loadPortalForBroker(id);
  return <EndorsementsBody portal={portal} basePath={`/broker/customers/${id}/view`} />;
}
