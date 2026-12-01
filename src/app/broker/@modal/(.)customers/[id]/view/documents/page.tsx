import { DocumentsBody } from "@/components/portal/documents-body";
import { db } from "@/db";
import { requireUser } from "@/server/auth/current-user";
import { loadPortalForBroker } from "@/server/broker-portal-page";
import { listCustomerEmails } from "@/server/services/evidence";

/** Links inside the modal replace history, so Close (router.back) leaves the modal in one step. */
export default async function ModalDocumentsBody({ params }: PageProps<"/broker/customers/[id]/view/documents">) {
  const { id } = await params;
  const [user, portal] = await Promise.all([requireUser("broker"), loadPortalForBroker(id)]);
  return <DocumentsBody emails={await listCustomerEmails(db, user, portal.customer.id)} basePath={`/broker/customers/${id}/view`} replaceNav />;
}
