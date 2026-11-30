"use client";

import { Check, ChevronRight, X } from "lucide-react";
import { useState } from "react";
import { Money } from "@/components/money";
import { CoverageIcon } from "@/components/policy/coverage-icon";
import { describeEvent } from "@/components/policy/timeline";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { COVERAGES } from "@/domain/catalog";
import { daysBetween, formatDate } from "@/domain/dates";
import { formatUSD } from "@/domain/money";
import type { CoverageLine } from "@/domain/types";
import type { PolicyView } from "@/server/services/policy-view";

/** The policy's coverages, one row each; a row opens everything about that coverage. */
export function CoverageLines({ view }: { view: PolicyView }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = view.snapshot.lines.find((l) => l.id === openId) ?? null;

  return (
    <>
      <ul className="-mx-2 divide-y">
        {view.snapshot.lines.map((line) => {
          const c = COVERAGES[line.coverageCode];
          const cur = view.lineCurrent[line.id];
          const removed = line.status === "voided";
          return (
            <li key={line.id}>
              <button
                type="button"
                onClick={() => setOpenId(line.id)}
                className="flex w-full items-start gap-4 rounded-lg px-2 py-4 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <CoverageIcon code={line.coverageCode} muted={removed} />
                <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className={removed ? "font-medium text-muted-foreground line-through" : "font-medium"}>{c.name}</span>
                      <LineBadge line={line} />
                    </div>
                    <p className="text-sm text-muted-foreground">{c.description}</p>
                    <p className="text-xs text-muted-foreground">
                      Limit {c.limitText}
                      {c.deductibleCents !== null && <> · Deductible {formatUSD(c.deductibleCents, { trimZeroCents: true })}</>}
                    </p>
                  </div>
                  {!removed && (
                    <div className="text-right text-sm">
                      <p>From {formatDate(cur?.effectiveOn ?? line.effectiveOn)}</p>
                      <p className="text-muted-foreground">{formatUSD(line.annualPremiumCents, { trimZeroCents: true })}/yr</p>
                    </div>
                  )}
                </div>
                <ChevronRight className="mt-2.5 size-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          );
        })}
      </ul>

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">{open && <CoverageDetails view={view} line={open} />}</DialogContent>
      </Dialog>
    </>
  );
}

function LineBadge({ line }: { line: CoverageLine }) {
  if (line.status === "voided") return <Badge variant="secondary">Removed</Badge>;
  if (line.source === "endorsement") return <Badge variant="secondary">Added mid-term</Badge>;
  return null;
}

/** Everything about one coverage: what it covers and doesn't, its limit and deductible, its dates, its cost this term and its history. */
function CoverageDetails({ view, line }: { view: PolicyView; line: CoverageLine }) {
  const { snapshot } = view;
  const c = COVERAGES[line.coverageCode];
  const removed = line.status === "voided";
  const cur = view.lineCurrent[line.id];
  const from = cur?.effectiveOn ?? line.effectiveOn;
  const to = snapshot.cancelledOn ?? snapshot.endOn;
  const charge = cur ? snapshot.entries.find((e) => e.id === cur.chargeEntryId) : undefined;

  // The actions behind this coverage's money: every event that posted an entry for it, oldest first.
  const eventIds = new Set(snapshot.entries.filter((e) => e.coverageLineId === line.id && e.policyEventId).map((e) => e.policyEventId!));
  const history = view.events.filter((e) => eventIds.has(e.id)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return (
    <>
      <DialogHeader className="pr-10">
        <div className="flex items-center gap-3">
          <CoverageIcon code={line.coverageCode} muted={removed} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <DialogTitle>{c.name}</DialogTitle>
              <LineBadge line={line} />
            </div>
            <DialogDescription>{c.description}</DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <List title="What's covered" items={c.covers} icon={<Check className="size-4 text-success" />} />
        <List title="What isn't" items={c.excludes} icon={<X className="size-4 text-muted-foreground" />} />
      </div>

      <div className="rounded-xl bg-muted p-4">
        <p className="text-xs font-medium text-muted-foreground">For example</p>
        <p className="mt-1">{c.example}</p>
      </div>

      <dl className="divide-y rounded-xl ring-1 ring-foreground/10">
        <Fact label="Limit" hint="The most the policy pays">
          {c.limitText}
        </Fact>
        {c.deductibleCents !== null && (
          <Fact label="Deductible" hint="What you pay towards each claim first">
            {formatUSD(c.deductibleCents, { trimZeroCents: true })}
          </Fact>
        )}
        <Fact label="Covered" hint={removed ? "Removed, so it was never in force" : snapshot.cancelledOn ? "Ended when the policy was cancelled" : "To the end of the policy term"}>
          {removed ? "—" : `${formatDate(from)} → ${formatDate(to)} · ${daysBetween(from, to)} days`}
        </Fact>
        <Fact label="Price" hint="For a full year of cover">
          {formatUSD(line.annualPremiumCents, { trimZeroCents: true })}/yr
        </Fact>
        <Fact label="This term" hint={removed ? "Its charge was reversed" : (charge?.explanation.text ?? "Charged for the days it covers")}>
          {removed ? <Money cents={0} /> : charge ? <Money cents={charge.amountCents} /> : "—"}
        </Fact>
      </dl>

      {history.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">History</p>
          <ol className="space-y-3">
            {history.map((e) => {
              const d = describeEvent(e);
              return (
                <li key={e.id} className="flex gap-3">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted">
                    <d.icon className="size-3.5" />
                  </span>
                  <div className="min-w-0 text-sm">
                    <p className="font-medium">{d.title}</p>
                    {d.detail && <p className="text-muted-foreground">{d.detail}</p>}
                    {e.reason && <p className="text-xs text-muted-foreground">Reason: “{e.reason}”</p>}
                    <p className="text-xs text-muted-foreground">
                      {formatDate(e.effectiveOn)}
                      {e.actorName && <> · {e.actorName}</>}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </>
  );
}

function List({ title, items, icon }: { title: string; items: string[]; icon: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">{title}</p>
      <ul className="space-y-1.5">
        {items.map((item) => (
          <li key={item} className="flex gap-2">
            <span className="mt-0.5 shrink-0">{icon}</span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Fact({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3">
      <div>
        <dt className="font-medium">{label}</dt>
        <dd className="text-xs text-muted-foreground">{hint}</dd>
      </div>
      <dd className="text-right font-medium tabular-nums">{children}</dd>
    </div>
  );
}
