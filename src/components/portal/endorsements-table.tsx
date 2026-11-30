"use client";

import { Signature } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { Money } from "@/components/money";
import { describeEvent } from "@/components/policy/timeline";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { describeEventForCustomer } from "@/domain/customer-copy";
import { formatDate } from "@/domain/dates";
import { ENDORSEMENT_TAGS, type EndorsementRow } from "./endorsement-rows";
import { PolicyLink } from "./policy-link";

/** Every change to the business's policies in one table; a row opens the full explanation. */
export function EndorsementsTable({ rows, coverageHref, replaceNav }: { rows: EndorsementRow[]; coverageHref: string; replaceNav?: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = rows.find((r) => r.event.id === openId) ?? null;

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={Signature}
        title="No changes yet."
        description="An endorsement changes your policy partway through its term, like adding cyber coverage. Changes your broker makes show up here, with what they cost."
      />
    );
  }

  return (
    <>
      <div className="rounded-2xl bg-card p-2">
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
            {rows.map(({ event, policyId, policyNumber, netCents }) => {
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
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted">
                        <d.icon className="size-4" />
                      </span>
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
      </div>

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent className="sm:max-w-lg">
          {open && <EndorsementDetail row={open} />}
        </DialogContent>
      </Dialog>
    </>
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
