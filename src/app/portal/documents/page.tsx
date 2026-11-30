import type { Metadata } from "next";
import { DocumentsBody } from "@/components/portal/documents-body";
import { db } from "@/db";
import { requireUser } from "@/server/auth/current-user";
import { listCustomerEmails } from "@/server/services/evidence";

export const metadata: Metadata = { title: "Documents" };

export default async function DocumentsPage() {
  const user = await requireUser("owner");
  const emails = user.customerId ? await listCustomerEmails(db, user, user.customerId) : [];
  return <DocumentsBody emails={emails} basePath="/portal" />;
}
