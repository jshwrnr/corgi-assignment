import { CoverageIcon } from "@/components/policy/coverage-icon";
import { Badge } from "@/components/ui/badge";
import { COVERAGES } from "@/domain/catalog";
import { formatDate } from "@/domain/dates";
import { formatUSD } from "@/domain/money";
import type { CoverageLine } from "@/domain/types";
import type { PolicyView } from "@/server/services/policy-view";

/** The policy's coverages, one row each: what it covers, its limit and deductible, when it starts and its yearly price. */
export function CoverageLines({ view }: { view: PolicyView }) {
  return (
    <ul className="-mx-2 divide-y">
      {view.snapshot.lines.map((line) => {
        const c = COVERAGES[line.coverageCode];
        const cur = view.lineCurrent[line.id];
        const removed = line.status === "voided";
        return (
          <li key={line.id} className="flex items-start gap-4 px-2 py-4">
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
          </li>
        );
      })}
    </ul>
  );
}

function LineBadge({ line }: { line: CoverageLine }) {
  if (line.status === "voided") return <Badge variant="secondary">Removed</Badge>;
  if (line.source === "endorsement") return <Badge variant="secondary">Added mid-term</Badge>;
  return null;
}
