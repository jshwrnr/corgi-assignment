import { exitHrefFor } from "@/components/portal/pick-policy";
import { loadPortalForBroker } from "@/server/broker-portal-page";
import { ViewBanner } from "./view-banner";
import { ViewTabs } from "./view-tabs";

export default async function ViewAsCustomerLayout({ children, params }: LayoutProps<"/broker/customers/[id]/view">) {
  const { id } = await params;
  const portal = await loadPortalForBroker(id);
  const byPolicy = Object.fromEntries(portal.policies.map((p) => [p.snapshot.id, exitHrefFor(portal, p.snapshot.id)]));
  return (
    <>
      <ViewBanner businessName={portal.customer.businessName} contactName={portal.customer.contactName} exitHrefs={{ default: exitHrefFor(portal, undefined), byPolicy }} />
      <ViewTabs basePath={`/broker/customers/${id}/view`} />
      {children}
    </>
  );
}
