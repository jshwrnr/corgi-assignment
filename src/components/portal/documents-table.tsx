"use client";

import { FileText, Mail } from "lucide-react";
import { useState } from "react";
import { EmptyTableRow } from "@/components/empty-table-row";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { SentEmail } from "@/server/services/evidence";
import { PolicyLink } from "./policy-link";
import { TableCard } from "@/components/table-card";

const when = (iso: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

/** One row per email; a row opens the email in full. */
export function DocumentsTable({ emails, coverageHref, replaceNav }: { emails: SentEmail[]; coverageHref: string; replaceNav?: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = emails.find((e) => e.id === openId) ?? null;

  return (
    <>
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Document</TableHead>
              <TableHead>Policy</TableHead>
              <TableHead className="text-right">Sent</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {emails.length === 0 && <EmptyTableRow colSpan={3} icon={FileText}>Nothing here yet. Policy summaries, receipts and notices we email you will show up here.</EmptyTableRow>}
            {emails.map((e) => (
              <TableRow key={e.id} className="relative cursor-pointer">
                <TableCell className="max-w-0 w-full font-medium">
                  {/* The button covers the whole row, so any cell opens the document. */}
                  <button type="button" onClick={() => setOpenId(e.id)} className="flex w-full min-w-0 items-center gap-3 text-left outline-none after:absolute after:inset-0 focus-visible:after:rounded-lg focus-visible:after:ring-3 focus-visible:after:ring-ring/50">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted">
                      <Mail className="size-4" />
                    </span>
                    <span className="truncate">{e.subject}</span>
                  </button>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {e.policyNumber ? <PolicyLink coverageHref={coverageHref} policyId={e.policyId} policyNumber={e.policyNumber} replace={replaceNav} /> : "—"}
                </TableCell>
                <TableCell className="text-right text-muted-foreground">{when(e.sentAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent className="sm:max-w-2xl">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle>{open.subject}</DialogTitle>
                <DialogDescription>
                  {when(open.sentAt)}
                  {open.policyNumber && <> · {open.policyNumber}</>}
                </DialogDescription>
              </DialogHeader>
              <div className="max-h-[60vh] overflow-y-auto rounded-xl bg-muted p-4">
                <pre className="whitespace-pre-wrap font-sans text-sm">{open.text}</pre>
              </div>
              <p className="text-xs text-muted-foreground">
                Sent to {open.intendedTo ?? "you"}
                {open.deliveredTo && open.deliveredTo !== open.intendedTo && <> (delivered to the demo inbox, since demo customers have fictional addresses)</>} through Resend · message{" "}
                <span className="font-mono">{open.messageId}</span>
              </p>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
