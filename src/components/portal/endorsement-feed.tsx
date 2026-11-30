import { Signature } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { describeEvent } from "@/components/policy/timeline";
import { Badge } from "@/components/ui/badge";
import { describeEventForCustomer } from "@/domain/customer-copy";
import { formatDate } from "@/domain/dates";
import type { PolicyView } from "@/server/services/policy-view";

const TAGS: Record<string, string> = { endorsement_added: "Added", endorsement_corrected: "Corrected", endorsement_voided: "Removed" };

export function EndorsementFeed({ view }: { view: PolicyView }) {
  const changes = view.events.filter((e) => e.type in TAGS);
  if (changes.length === 0) {
    return (
      <EmptyState
        icon={Signature}
        title="No changes yet."
        description="An endorsement changes your policy partway through its term, like adding cyber coverage. Changes your broker makes show up here, with what they cost."
      />
    );
  }
  return (
    <ol className="space-y-3">
      {changes.map((e) => {
        const d = describeEvent(e);
        return (
          <li key={e.id} className="flex gap-4 rounded-2xl bg-card p-5">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
              <d.icon className="size-5" />
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium">{d.title}</p>
                <Badge variant="secondary">{TAGS[e.type]}</Badge>
              </div>
              <p className="text-sm">{describeEventForCustomer(e)}</p>
              {e.reason && <p className="text-xs text-muted-foreground">Reason: “{e.reason}”</p>}
              <p className="text-xs text-muted-foreground">Changed on {formatDate(e.effectiveOn)}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
