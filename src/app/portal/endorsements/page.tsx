import type { Metadata } from "next";
import { EndorsementsBody } from "@/components/portal/pages";
import { loadOwnPortal } from "@/server/portal-page";

export const metadata: Metadata = { title: "Endorsements" };

export default async function EndorsementsPage({ searchParams }: PageProps<"/portal/endorsements">) {
  const [portal, params] = await Promise.all([loadOwnPortal(), searchParams]);
  return <EndorsementsBody portal={portal} policyParam={params.policy} basePath="/portal" />;
}
