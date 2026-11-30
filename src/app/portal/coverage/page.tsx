import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CoverageListBody } from "@/components/portal/pages";
import { findPolicy, singlePolicyRedirect } from "@/components/portal/pick-policy";
import { loadOwnPortal } from "@/server/portal-page";

export const metadata: Metadata = { title: "Coverage" };

export default async function CoveragePage({ searchParams }: PageProps<"/portal/coverage">) {
  const [portal, params] = await Promise.all([loadOwnPortal(), searchParams]);
  // Old links (`/portal/coverage?policy=…`) open that policy's coverage page.
  if (typeof params.policy === "string" && findPolicy(portal, params.policy)) redirect(`/portal/coverage/${params.policy}`);
  const single = singlePolicyRedirect(portal, "/portal/coverage");
  if (single) redirect(single);
  return <CoverageListBody portal={portal} basePath="/portal" />;
}
