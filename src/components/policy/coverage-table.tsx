import type { ReactNode } from "react";
import { Money } from "@/components/money";
import { CoverageIcon } from "@/components/policy/coverage-icon";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { COVERAGES } from "@/domain/catalog";
import { formatDate } from "@/domain/dates";
import { formatUSD } from "@/domain/money";
import type { CoverageLine } from "@/domain/types";
import type { PolicyView } from "@/server/services/policy-view";

export function CoverageTable({ lines, current, actions }: { lines: CoverageLine[]; current: PolicyView["lineCurrent"]; actions?: (line: CoverageLine) => ReactNode }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Coverage</TableHead>
          <TableHead>Effective</TableHead>
          <TableHead className="text-right">Annual</TableHead>
          <TableHead className="text-right">Charge</TableHead>
          {actions && <TableHead className="w-0" />}
        </TableRow>
      </TableHeader>
      <TableBody>
        {lines.map((line) => {
          const c = COVERAGES[line.coverageCode];
          const cur = current[line.id];
          const voided = line.status === "voided";
          return (
            <TableRow key={line.id} className={voided ? "text-muted-foreground" : undefined}>
              <TableCell className="py-3">
                <div className="flex items-center gap-3">
                  <CoverageIcon code={line.coverageCode} muted={voided} className="size-8 [&_svg]:size-4" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{c.name}</span>
                      {line.source === "endorsement" && !voided && <Badge variant="secondary">Endorsement</Badge>}
                      {voided && <Badge variant="secondary">Removed</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Limit {c.limitText}
                      {c.deductibleCents !== null && <> · Deductible {formatUSD(c.deductibleCents, { trimZeroCents: true })}</>}
                    </p>
                  </div>
                </div>
              </TableCell>
              <TableCell className="tabular-nums">{formatDate(cur?.effectiveOn ?? line.effectiveOn)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatUSD(line.annualPremiumCents, { trimZeroCents: true })}</TableCell>
              <TableCell className="text-right">{voided || !cur ? "—" : <Money cents={cur.chargeCents} />}</TableCell>
              {actions && <TableCell className="text-right">{voided ? null : actions(line)}</TableCell>}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
