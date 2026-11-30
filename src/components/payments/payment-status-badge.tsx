import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { PaymentView } from "@/server/services/policy-view";

const STYLES: Record<PaymentView["status"], { label: string; className: string }> = {
  pending: { label: "Pending", className: "bg-muted text-muted-foreground" },
  processing: { label: "Processing", className: "bg-warning/10 text-warning" },
  succeeded: { label: "Paid", className: "bg-success/10 text-success" },
  failed: { label: "Failed", className: "bg-destructive/10 text-destructive" },
};

/** Status of a payment or refund. A failed one explains itself in a tooltip (hover or focus the badge). */
export function PaymentStatusBadge({ status, direction, failureReason }: { status: PaymentView["status"]; direction: PaymentView["direction"]; failureReason?: string | null }) {
  const s = STYLES[status];
  const label = direction === "out" && status === "succeeded" ? "Refunded" : s.label;
  if (status !== "failed") return <Badge className={s.className}>{label}</Badge>;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" aria-label={`${label}: see why`} className="cursor-default rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <Badge className={cn(s.className, "transition-colors hover:bg-destructive/20")}>{label}</Badge>
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">
        {/* The tooltip lays children out in a row; one block keeps the title above the reason. */}
        <div className="space-y-0.5">
          <p className="font-medium">{direction === "in" ? "No payment taken" : "No refund sent"}</p>
          {failureReason && <p className="text-background/80">{failureReason}</p>}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}
