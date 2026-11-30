import { SectionBreadcrumb } from "@/components/portal/section-breadcrumb";
import { findPolicy } from "@/components/portal/pick-policy";
import { loadOwnPortal } from "@/server/portal-page";

/** Header breadcrumb on a policy's coverage page, when it's a sub-page of the policies list (more than one policy). */
export default async function PolicyCoverageCrumbs({ params }: PageProps<"/portal/coverage/[policyId]">) {
  const [portal, { policyId }] = await Promise.all([loadOwnPortal(), params]);
  const view = findPolicy(portal, policyId);
  return view && portal.policies.length > 1 ? <SectionBreadcrumb section="Coverage" sectionHref="/portal/coverage" policyNumber={view.policyNumber} /> : null;
}
