"use client";

import { ArrowDownNarrowWide, ArrowDownWideNarrow, FileText, Mail, SearchX, Shield } from "lucide-react";
import { useMemo, useState } from "react";
import { EmptyTableRow } from "@/components/empty-table-row";
import { RowIcon } from "@/components/row-icon";
import { SearchField } from "@/components/search-field";
import { ALL, DATE_SORTS, type DateSort, policyOptions, ToolbarSelect } from "@/components/toolbar-select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { SentEmail } from "@/server/services/evidence";
import { PolicyLink } from "./policy-link";
import { TableCard } from "@/components/table-card";

const when = (iso: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

/** One row per email, under a toolbar to search them, filter them by policy and sort them by date; a row opens the email in full. */
export function DocumentsTable({ emails, coverageHref, replaceNav }: { emails: SentEmail[]; coverageHref: string; replaceNav?: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = emails.find((e) => e.id === openId) ?? null;
  const [q, setQ] = useState("");
  const [policy, setPolicy] = useState(ALL);
  const [sort, setSort] = useState<DateSort>("newest");

  const policies = useMemo(() => policyOptions(emails.map((e) => ({ policyId: e.policyId, policyNumber: e.policyNumber ?? e.policyId }))), [emails]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return emails
      .filter((e) => policy === ALL || e.policyId === policy)
      .filter((e) => !needle || `${e.subject} ${e.policyNumber ?? ""} ${e.text}`.toLowerCase().includes(needle))
      .sort((a, b) => (sort === "newest" ? b.sentAt.localeCompare(a.sentAt) : a.sentAt.localeCompare(b.sentAt)));
  }, [emails, q, policy, sort]);

  const SortIcon = sort === "newest" ? ArrowDownWideNarrow : ArrowDownNarrowWide;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <SearchField value={q} onChange={setQ} label="Search documents" />
        <ToolbarSelect label="Policy" icon={Shield} value={policy} onChange={setPolicy} options={policies} />
        <ToolbarSelect label="Sort" icon={SortIcon} value={sort} onChange={setSort} options={DATE_SORTS} />
      </div>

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
            {emails.length > 0 && shown.length === 0 && <EmptyTableRow colSpan={3} icon={SearchX}>No documents match your search.</EmptyTableRow>}
            {shown.map((e) => (
              <TableRow key={e.id} className="relative cursor-pointer">
                <TableCell className="max-w-0 w-full font-medium">
                  {/* The button covers the whole row, so any cell opens the document. */}
                  <button type="button" onClick={() => setOpenId(e.id)} className="flex w-full min-w-0 items-center gap-3 text-left outline-none after:absolute after:inset-0 focus-visible:after:rounded-lg focus-visible:after:ring-3 focus-visible:after:ring-ring/50">
                    <RowIcon icon={Mail} />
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
              <div className="max-h-[60vh] overflow-y-auto rounded-xl border bg-background p-4">
                <pre className="whitespace-pre-wrap font-sans text-sm">{open.text}</pre>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
