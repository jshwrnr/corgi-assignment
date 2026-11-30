import { Badge } from "@/components/ui/badge";
import type { PaymentView } from "@/server/services/policy-view";

const STYLES: Record<PaymentView["status"], { label: string; className: string }> = {
  pending: { label: "Pending", className: "bg-muted text-muted-foreground" },
  processing: { label: "Processing", className: "bg-warning/10 text-warning" },
  succeeded: { label: "Paid", className: "bg-success/10 text-success" },
  failed: { label: "Failed", className: "bg-destructive/10 text-destructive" },
};

export function PaymentStatusBadge({ status, direction }: { status: PaymentView["status"]; direction: PaymentView["direction"] }) {
  const s = STYLES[status];
  const label = direction === "out" && status === "succeeded" ? "Refunded" : s.label;
  return <Badge className={s.className}>{label}</Badge>;
}
