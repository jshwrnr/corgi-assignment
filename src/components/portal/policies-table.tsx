"use client";

import { ArrowDownNarrowWide, ArrowDownWideNarrow, Banknote, SearchX, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { EmptyTableRow } from "@/components/empty-table-row";
import { BalanceBadge, PolicyStatusBadge } from "@/components/policy/status-badge";
import { RowIcon } from "@/components/row-icon";
import { SearchField } from "@/components/search-field";
import { TableCard } from "@/components/table-card";
import { ALL, DATE_SORTS, type DateSort, ToolbarSelect } from "@/components/toolbar-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { COVERAGES } from "@/domain/catalog";
import { formatDate } from "@/domain/dates";
import type { PolicyView } from "@/server/services/policy-view";

const coverageNames = (p: PolicyView) =>
  p.snapshot.lines
    .filter((l) => l.status !== "voided")
    .map((l) => COVERAGES[l.coverageCode].name)
    .join(", ");

type BalanceFilter = typeof ALL | "due" | "credit" | "paid";
const BALANCES: { value: BalanceFilter; label: string }[] = [
  { value: ALL, label: "All balances" },
  { value: "due", label: "Amount due" },
  { value: "credit", label: "In credit" },
  { value: "paid", label: "Paid up" },
];
const balanceOf = ({ balance }: PolicyView): Exclude<BalanceFilter, typeof ALL> => (balance.amountDueCents > 0 ? "due" : balance.creditCents > 0 ? "credit" : "paid");

/**
 * One row per policy; a row opens that policy's page in the section (`${sectionHref}/[policyId]`).
 * Coverage lists what each policy covers; Billing lists what's owed on each, under a toolbar to search the policies,
 * filter them by balance and sort them by start date.
 */
export function PoliciesTable({ policies, sectionHref, show, replace }: { policies: PolicyView[]; sectionHref: string; show: "coverage" | "balance"; replace?: boolean }) {
  const toolbar = show === "balance";
  const [q, setQ] = useState("");
  const [balance, setBalance] = useState<BalanceFilter>(ALL);
  const [sort, setSort] = useState<DateSort>("newest");

  const shown = useMemo(() => {
    if (!toolbar) return policies;
    const needle = q.trim().toLowerCase();
    return policies
      .filter((p) => balance === ALL || balanceOf(p) === balance)
      .filter((p) => !needle || `${p.policyNumber} ${coverageNames(p)}`.toLowerCase().includes(needle))
      .sort((a, b) => (sort === "newest" ? b.snapshot.startOn.localeCompare(a.snapshot.startOn) : a.snapshot.startOn.localeCompare(b.snapshot.startOn)));
  }, [toolbar, policies, q, balance, sort]);

  const SortIcon = sort === "newest" ? ArrowDownWideNarrow : ArrowDownNarrowWide;

  return (
    <div className="flex flex-col gap-4">
      {toolbar && (
        <div className="flex flex-wrap items-center gap-2">
          <SearchField value={q} onChange={setQ} label="Search policies" />
          <ToolbarSelect label="Balance" icon={Banknote} value={balance} onChange={setBalance} options={BALANCES} />
          <ToolbarSelect label="Sort" icon={SortIcon} value={sort} onChange={setSort} options={DATE_SORTS} />
        </div>
      )}
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Policy</TableHead>
              <TableHead>Term</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className={show === "balance" ? "text-right" : undefined}>{show === "balance" ? "Balance" : "Covers"}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.length === 0 && <EmptyTableRow colSpan={4} icon={SearchX}>No policies match your search.</EmptyTableRow>}
            {shown.map((p) => (
              <TableRow key={p.snapshot.id} className="relative">
                <TableCell className="font-medium">
                  <Link href={`${sectionHref}/${p.snapshot.id}`} replace={replace} className="flex items-center gap-3 outline-none after:absolute after:inset-0 focus-visible:after:rounded-lg focus-visible:after:ring-3 focus-visible:after:ring-ring/50">
                    <RowIcon icon={ShieldCheck} />
                    {p.policyNumber}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {formatDate(p.snapshot.startOn)} → {formatDate(p.snapshot.endOn)}
                </TableCell>
                <TableCell>
                  <PolicyStatusBadge status={p.snapshot.status} />
                </TableCell>
                {show === "balance" ? (
                  <TableCell className="text-right">
                    <BalanceBadge balance={p.balance} />
                  </TableCell>
                ) : (
                  <TableCell className="max-w-64 truncate text-muted-foreground">{coverageNames(p)}</TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>
    </div>
  );
}
