"use client";

import { ArrowDownNarrowWide, ArrowDownWideNarrow, CheckCircle2, CircleAlert, Plug, SearchX } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { EmptyTableRow } from "@/components/empty-table-row";
import { SearchField } from "@/components/search-field";
import { TableCard } from "@/components/table-card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { IntegrationEventRow } from "@/server/services/evidence";
import { EventPayloadDialog } from "./event-payload-dialog";

const when = (iso: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" }).format(new Date(iso));

export type ProviderFilter = "all" | IntegrationEventRow["provider"];
type Sort = "newest" | "oldest";

/** The Integrations log: one row per Stripe webhook or Resend send, under a toolbar to search them, filter them by provider and sort them by time. */
export function IntegrationEventsTable({ events, initialProvider }: { events: IntegrationEventRow[]; initialProvider: ProviderFilter }) {
  const [q, setQ] = useState("");
  const [provider, setProvider] = useState<ProviderFilter>(initialProvider);
  const [sort, setSort] = useState<Sort>("newest");

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return events
      .filter((e) => provider === "all" || e.provider === provider)
      .filter((e) => !needle || `${e.provider} ${e.type} ${e.eventId} ${e.policyNumber ?? ""}`.toLowerCase().includes(needle))
      .sort((a, b) => (sort === "newest" ? b.receivedAt.localeCompare(a.receivedAt) : a.receivedAt.localeCompare(b.receivedAt)));
  }, [events, q, provider, sort]);

  const SortIcon = sort === "newest" ? ArrowDownWideNarrow : ArrowDownNarrowWide;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <SearchField value={q} onChange={setQ} label="Search events" />
        <Select value={provider} onValueChange={(v) => setProvider(v as ProviderFilter)}>
          <SelectTrigger aria-label="Provider" className="data-[size=default]:h-10">
            <Plug className="text-muted-foreground" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="all">All providers</SelectItem>
              <SelectItem value="stripe">Stripe</SelectItem>
              <SelectItem value="resend">Resend</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
        <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
          <SelectTrigger aria-label="Sort" className="data-[size=default]:h-10">
            <SortIcon className="text-muted-foreground" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="newest">Newest first</SelectItem>
              <SelectItem value="oldest">Oldest first</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      <TableCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Provider</TableHead>
              <TableHead>Event</TableHead>
              <TableHead>Policy</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Received</TableHead>
              <TableHead className="w-0">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.length === 0 && <EmptyTableRow colSpan={6} icon={SearchX}>No events match your search.</EmptyTableRow>}
            {shown.map((e) => {
              const failed = e.type === "email.failed";
              const done = !!e.processedAt && !failed;
              return (
                <TableRow key={e.id}>
                  <TableCell>
                    <Badge variant="secondary" className={e.provider === "stripe" ? "bg-[#635bff]/10 text-[#635bff]" : "bg-foreground/10"}>
                      {e.provider === "stripe" ? "Stripe" : "Resend"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <p className="font-mono text-xs">{e.type}</p>
                    {e.eventId.startsWith("evt_seed_") && <p className="text-xs text-muted-foreground">Seeded demo data</p>}
                    {failed && <p className="max-w-md truncate text-xs text-destructive">{String((e.payload as { error?: unknown })?.error ?? "")}</p>}
                  </TableCell>
                  <TableCell>
                    {e.policyNumber && e.policyId ? (
                      <Link href={`/broker/policies/${e.policyId}`} className="font-medium text-primary hover:underline">
                        {e.policyNumber}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {failed ? (
                      <span className="flex items-center gap-1 text-destructive">
                        <CircleAlert className="size-3.5" /> Failed
                      </span>
                    ) : done ? (
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="size-3.5 text-success" /> Processed
                      </span>
                    ) : (
                      <span className="text-muted-foreground">Received</span>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">{when(e.receivedAt)}</TableCell>
                  <TableCell className="text-right">
                    <EventPayloadDialog type={e.type} eventId={e.eventId} payload={e.payload} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableCard>
    </div>
  );
}
