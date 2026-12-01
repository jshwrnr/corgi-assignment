"use client";

import { ArrowDownAZ, ArrowDownNarrowWide, ArrowDownWideNarrow, Eye, FilePlus, FileText, MoreHorizontal, SearchX } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { EmptyTableRow } from "@/components/empty-table-row";
import { OrganizationLogo } from "@/components/organization-logo";
import { SearchField } from "@/components/search-field";
import { TableCard } from "@/components/table-card";
import { ALL, ToolbarSelect } from "@/components/toolbar-select";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export interface CustomerRow {
  id: string;
  businessName: string;
  contactName: string;
  email: string;
  createdAt: Date;
  policyCount: number;
}

type PoliciesFilter = typeof ALL | "with" | "without";
const POLICY_FILTERS: { value: PoliciesFilter; label: string }[] = [
  { value: ALL, label: "All customers" },
  { value: "with", label: "With policies" },
  { value: "without", label: "No policies yet" },
];

type Sort = "newest" | "oldest" | "name";
const SORTS: { value: Sort; label: string }[] = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "name", label: "Name A–Z" },
];
const SORT_ICONS = { newest: ArrowDownWideNarrow, oldest: ArrowDownNarrowWide, name: ArrowDownAZ } as const;

const compare: Record<Sort, (a: CustomerRow, b: CustomerRow) => number> = {
  newest: (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  oldest: (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
  name: (a, b) => a.businessName.localeCompare(b.businessName),
};

/** The broker's customers, under a toolbar to search them (business, contact, email), filter by whether they have a policy, and sort them. */
export function CustomersTable({ customers }: { customers: CustomerRow[] }) {
  const [q, setQ] = useState("");
  const [hasPolicies, setHasPolicies] = useState<PoliciesFilter>(ALL);
  const [sort, setSort] = useState<Sort>("newest");

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return customers
      .filter((c) => hasPolicies === ALL || (hasPolicies === "with" ? c.policyCount > 0 : c.policyCount === 0))
      .filter((c) => !needle || `${c.businessName} ${c.contactName} ${c.email}`.toLowerCase().includes(needle))
      .sort(compare[sort]);
  }, [customers, q, hasPolicies, sort]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <SearchField value={q} onChange={setQ} label="Search customers" />
        <ToolbarSelect label="Policies" icon={FileText} value={hasPolicies} onChange={setHasPolicies} options={POLICY_FILTERS} />
        <ToolbarSelect label="Sort" icon={SORT_ICONS[sort]} value={sort} onChange={setSort} options={SORTS} />
      </div>
      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Business</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead className="text-right">Policies</TableHead>
              <TableHead className="w-0">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.length === 0 && (
              <EmptyTableRow colSpan={4} icon={SearchX}>
                No customers match your search.
              </EmptyTableRow>
            )}
            {shown.map((c) => (
              <TableRow key={c.id}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <OrganizationLogo name={c.businessName} tone="muted" />
                    <span className="font-medium">{c.businessName}</span>
                  </div>
                </TableCell>
                <TableCell>
                  <p>{c.contactName}</p>
                  <p className="text-xs text-muted-foreground">{c.email}</p>
                </TableCell>
                <TableCell className="text-right tabular-nums">{c.policyCount}</TableCell>
                <TableCell className="text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${c.businessName}`}>
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem asChild>
                        <Link href={`/broker/customers/${c.id}/view/coverage`}>
                          <Eye /> View as customer
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link href={`/broker/policies/new?customerId=${c.id}`}>
                          <FilePlus /> Issue policy
                        </Link>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>
    </div>
  );
}
