import { CoverageIcon } from "@/components/policy/coverage-icon";
import { Badge } from "@/components/ui/badge";
import { COVERAGES } from "@/domain/catalog";
import { daysBetween, formatDate } from "@/domain/dates";
import { formatUSD } from "@/domain/money";
import type { PolicyView } from "@/server/services/policy-view";

export function CoverageOverview({ view }: { view: PolicyView }) {
  const { snapshot } = view;
  const active = snapshot.status === "active";
  return (
    <section className="space-y-5 rounded-xl bg-card p-5 ring-1 ring-foreground/10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">
            Commercial General Liability · {view.policyNumber}
          </p>
          <p className="text-xl font-semibold tracking-tight">
            {formatDate(snapshot.startOn)} → {formatDate(snapshot.endOn)}
          </p>
          <p className="text-sm text-muted-foreground">
            {daysBetween(snapshot.startOn, snapshot.endOn)} days of cover
          </p>
        </div>
        {active ? (
          <Badge className="bg-success/10 text-success">Active</Badge>
        ) : (
          <Badge variant="secondary">
            Cancelled from {formatDate(snapshot.cancelledOn!)}
          </Badge>
        )}
      </div>
      {!active && (
        <p className="rounded-xl bg-muted p-4 text-sm">
          This policy was cancelled from {formatDate(snapshot.cancelledOn!)}.
          You were covered until then, and premium for the days after that was
          taken off your bill. See Billing for what that means for you.
        </p>
      )}
      <ul className="divide-y">
        {snapshot.lines.map((line) => {
          const c = COVERAGES[line.coverageCode];
          const cur = view.lineCurrent[line.id];
          const removed = line.status === "voided";
          return (
            <li
              key={line.id}
              className="flex items-start gap-4 py-4 first:pt-0 last:pb-0"
            >
              <CoverageIcon code={line.coverageCode} muted={removed} />
              <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={
                        removed
                          ? "font-medium text-muted-foreground line-through"
                          : "font-medium"
                      }
                    >
                      {c.name}
                    </span>
                    {line.source === "endorsement" && !removed && (
                      <Badge variant="secondary">Added mid-term</Badge>
                    )}
                    {removed && <Badge variant="secondary">Removed</Badge>}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {c.description}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Limit {c.limitText}
                    {c.deductibleCents !== null && (
                      <>
                        {" "}
                        · Deductible{" "}
                        {formatUSD(c.deductibleCents, { trimZeroCents: true })}
                      </>
                    )}
                  </p>
                </div>
                {!removed && (
                  <div className="text-right text-sm">
                    <p>
                      From {formatDate(cur?.effectiveOn ?? line.effectiveOn)}
                    </p>
                    <p className="text-muted-foreground">
                      {formatUSD(line.annualPremiumCents, {
                        trimZeroCents: true,
                      })}
                      /yr
                    </p>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
