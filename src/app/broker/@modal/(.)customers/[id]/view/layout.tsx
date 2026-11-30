import { ViewTabs } from "@/app/broker/customers/[id]/view/view-tabs";
import { loadPortalForBroker } from "@/server/broker-portal-page";
import { ViewAsCustomerModal } from "./view-as-customer-modal";

/**
 * "View as customer" opened from inside the broker app: the customer's screens in a large modal over the page.
 * A direct link or refresh skips this and renders the full-page version at /broker/customers/[id]/view.
 */
export default async function ViewAsCustomerModalLayout({ children, params }: LayoutProps<"/broker/customers/[id]/view">) {
  const { id } = await params;
  const portal = await loadPortalForBroker(id);
  return (
    <ViewAsCustomerModal businessName={portal.customer.businessName} contactName={portal.customer.contactName}>
      <ViewTabs basePath={`/broker/customers/${id}/view`} replace />
      {children}
    </ViewAsCustomerModal>
  );
}
