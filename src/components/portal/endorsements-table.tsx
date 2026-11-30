"use client";

import { ArrowDownNarrowWide, ArrowDownWideNarrow, ListFilter, SearchX, Shield, Signature } from "lucide-react";
import { useMemo, useState } from "react";
import { EmptyTableRow } from "@/components/empty-table-row";
import { RowIcon } from "@/components/row-icon";
import { SearchField } from "@/components/search-field";
import { ALL, DATE_SORTS, type DateSort, policyOptions, ToolbarSelect } from "@/components/toolbar-select";
import { Money } from "@/components/money";
import { describeEvent } from "@/components/policy/timeline";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { describeEventForCustomer } from "@/domain/customer-copy";
import { formatDate } from "@/domain/dates";
import { ENDORSEMENT_TAGS, type EndorsementRow } from "./endorsement-rows";
import { PolicyLink } from "./policy-link";
import { TableCard } from "@/components/table-card";

const KINDS = [{ value: ALL, label: "All changes" }, ...Object.entries(ENDORSEMENT_TAGS).map(([value, label]) => ({ value, label }))];

/**
 * Every change to the business's policies in one table, under a toolbar to search them, filter them by policy and
 * kind, and sort them by when they were made; a row opens the full explanation.
 */
export function EndorsementsTable({ rows, coverageHref, replaceNav }: { rows: EndorsementRow[]; coverageHref: string; replaceNav?: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = rows.find((r) => r.event.id === openId) ?? null;
  const [q, setQ] = useState("");
  const [policy, setPolicy] = useState(ALL);
  const [kind, setKind] = useState(ALL);
  const [sort, setSort] = useState<DateSort>("newest");

  const policies = useMemo(() => policyOptions(rows), [rows]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .filter((r) => policy === ALL || r.policyId === policy)
      .filter((r) => kind === ALL || r.event.type === kind)
      .filter((r) => !needle || `${describeEvent(r.event).title} ${ENDORSEMENT_TAGS[r.event.type]} ${r.policyNumber} ${r.event.reason ?? ""}`.toLowerCase().includes(needle))
      .sort((a, b) => (sort === "newest" ? b.event.createdAt.localeCompare(a.event.createdAt) : a.event.createdAt.localeCompare(b.event.createdAt)));
  }, [rows, q, policy, kind, sort]);

  const SortIcon = sort === "newest" ? ArrowDownWideNarrow : ArrowDownNarrowWide;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <SearchField value={q} onChange={setQ} label="Search changes" />
        <ToolbarSelect label="Policy" icon={Shield} value={policy} onChange={setPolicy} options={policies} />
        <ToolbarSelect label="Kind of change" icon={ListFilter} value={kind} onChange={setKind} options={KINDS} />
        <ToolbarSelect label="Sort" icon={SortIcon} value={sort} onChange={setSort} options={DATE_SORTS} />
      </div>

      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Change</TableHead>
              <TableHead>Policy</TableHead>
              <TableHead>Changed on</TableHead>
              <TableHead className="text-right">Cost</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <EmptyTableRow colSpan={4} icon={Signature}>No changes yet. When your broker changes a policy partway through its term, like adding cyber coverage, it shows up here with what it cost.</EmptyTableRow>
            )}
            {rows.length > 0 && shown.length === 0 && <EmptyTableRow colSpan={4} icon={SearchX}>No changes match your search.</EmptyTableRow>}
            {shown.map(({ event, policyId, policyNumber, netCents }) => {
              const d = describeEvent(event);
              return (
                <TableRow key={event.id} className="relative cursor-pointer">
                  <TableCell className="w-full max-w-0 font-medium">
                    {/* The button covers the whole row, so any cell opens the change. */}
                    <button
                      type="button"
                      onClick={() => setOpenId(event.id)}
                      className="flex w-full min-w-0 items-center gap-3 text-left outline-none after:absolute after:inset-0 focus-visible:after:rounded-lg focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
                    >
                      <RowIcon icon={d.icon} />
                      <span className="truncate">{d.title}</span>
                      <Badge variant="secondary">{ENDORSEMENT_TAGS[event.type]}</Badge>
                    </button>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    <PolicyLink coverageHref={coverageHref} policyId={policyId} policyNumber={policyNumber} replace={replaceNav} />
                  </TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(event.effectiveOn)}</TableCell>
                  <TableCell className="text-right">
                    <Money cents={netCents} signed />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableCard>

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent className="sm:max-w-lg">
          {open && <EndorsementDetail row={open} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function EndorsementDetail({ row: { event, policyNumber, netCents } }: { row: EndorsementRow }) {
  const d = describeEvent(event);
  return (
    <>
      <DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          <DialogTitle>{d.title}</DialogTitle>
          <Badge variant="secondary">{ENDORSEMENT_TAGS[event.type]}</Badge>
        </div>
        <DialogDescription>
          {policyNumber} · changed on {formatDate(event.effectiveOn)}
        </DialogDescription>
      </DialogHeader>
      <p className="text-sm">{describeEventForCustomer(event)}</p>
      <dl className="space-y-2 rounded-xl bg-muted p-4 text-sm">
        {d.detail && (
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Calculation</dt>
            <dd className="text-right">{d.detail}</dd>
          </div>
        )}
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Effect on your balance</dt>
          <dd className="font-medium">
            <Money cents={netCents} signed />
          </dd>
        </div>
        {event.reason && (
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Reason</dt>
            <dd className="text-right">“{event.reason}”</dd>
          </div>
        )}
      </dl>
    </>
  );
}
