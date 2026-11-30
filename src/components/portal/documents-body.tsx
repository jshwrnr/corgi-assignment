import { FileText } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageTitle } from "@/components/page-title";
import type { SentEmail } from "@/server/services/evidence";
import { DocumentsTable } from "./documents-table";

/** Every email we've sent about this business's policies, readable in full. */
export function DocumentsBody({ emails, basePath, replaceNav }: { emails: SentEmail[]; basePath: string; replaceNav?: boolean }) {
  return (
    <>
      <PageTitle title="Documents" description="Policy summaries, receipts and notices we've emailed you." />
      {emails.length === 0 ? (
        <EmptyState icon={FileText} title="No documents yet." description="Policy summaries, receipts and notices we email you will appear here." />
      ) : (
        <DocumentsTable emails={emails} coverageHref={`${basePath}/coverage`} replaceNav={replaceNav} />
      )}
    </>
  );
}
