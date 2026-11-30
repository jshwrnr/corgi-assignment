import { ChevronRight, FileText, Mail } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageTitle } from "@/components/page-title";
import type { SentEmail } from "@/server/services/evidence";

const when = (iso: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

/** Every email we've sent about this business's policies, readable in full. */
export function DocumentsBody({ emails }: { emails: SentEmail[] }) {
  return (
    <>
      <PageTitle lead="Your" highlight="Documents." description="Policy summaries, receipts and notices we've emailed you." />
      {emails.length === 0 ? (
        <EmptyState icon={FileText} title="No documents yet." description="Your policy documents and receipts will appear here once your broker issues a policy." />
      ) : (
        <ul className="space-y-3">
          {emails.map((e) => (
            <li key={e.id}>
              <details className="group rounded-2xl bg-card">
                <summary className="flex cursor-pointer list-none items-center gap-4 p-5 [&::-webkit-details-marker]:hidden">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
                    <Mail className="size-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{e.subject}</p>
                    <p className="text-xs text-muted-foreground">
                      {when(e.sentAt)}
                      {e.policyNumber && <> · {e.policyNumber}</>}
                    </p>
                  </div>
                  <ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90" />
                </summary>
                <div className="space-y-3 border-t px-5 py-4">
                  <pre className="whitespace-pre-wrap font-sans text-sm">{e.text}</pre>
                  <p className="text-xs text-muted-foreground">
                    Sent to {e.intendedTo ?? "you"}
                    {e.deliveredTo && e.deliveredTo !== e.intendedTo && <> (delivered to the demo inbox, since demo customers have fictional addresses)</>} through Resend · message {e.messageId}
                  </p>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
