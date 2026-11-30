import type { Metadata } from "next";
import { CoverageBody } from "@/components/portal/pages";
import { loadOwnPortal } from "@/server/portal-page";

export const metadata: Metadata = { title: "Coverage" };

export default async function CoveragePage({ searchParams }: PageProps<"/portal/coverage">) {
  const [portal, params] = await Promise.all([loadOwnPortal(), searchParams]);
  return <CoverageBody portal={portal} policyParam={params.policy} basePath="/portal" />;
}
