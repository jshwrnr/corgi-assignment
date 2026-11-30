import { PageTitle } from "@/components/page-title";
import type { SentEmail } from "@/server/services/evidence";
import { DocumentsTable } from "./documents-table";

/** Every email we've sent about this business's policies, readable in full. The table shows even before there are any. */
export function DocumentsBody({ emails, basePath, replaceNav }: { emails: SentEmail[]; basePath: string; replaceNav?: boolean }) {
  return (
    <>
      <PageTitle title="Documents" description="Policy summaries, receipts and notices we've emailed you." />
      <DocumentsTable emails={emails} coverageHref={`${basePath}/coverage`} replaceNav={replaceNav} />
    </>
  );
}
