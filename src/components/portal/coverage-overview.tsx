import { Badge } from "@/components/ui/badge";
import { CoverageLines } from "./coverage-lines";
import { daysBetween, formatDate } from "@/domain/dates";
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
      <CoverageLines view={view} />
    </section>
  );
}
