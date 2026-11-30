import { Badge } from "@/components/ui/badge";
import type { Balance } from "@/domain/balance";
import { formatUSD } from "@/domain/money";

export function PolicyStatusBadge({ status }: { status: "active" | "cancelled" }) {
  return status === "active" ? (
    <Badge className="bg-success/10 text-success">Active</Badge>
  ) : (
    <Badge variant="secondary" className="text-muted-foreground">Cancelled</Badge>
  );
}

export function BalanceBadge({ balance }: { balance: Balance }) {
  if (balance.amountDueCents > 0) return <Badge className="bg-primary/10 text-[#1d4ed8]">{formatUSD(balance.amountDueCents)} due</Badge>;
  if (balance.creditCents > 0) return <Badge className="bg-success/10 text-success">{formatUSD(balance.creditCents)} credit</Badge>;
  return <Badge variant="secondary" className="text-muted-foreground">Paid up</Badge>;
}
