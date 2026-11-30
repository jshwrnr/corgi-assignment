import type { Metadata } from "next";
import { EndorsementsBody } from "@/components/portal/pages";
import { loadOwnPortal } from "@/server/portal-page";

export const metadata: Metadata = { title: "Endorsements" };

export default async function EndorsementsPage() {
  const portal = await loadOwnPortal();
  return <EndorsementsBody portal={portal} basePath="/portal" />;
}
