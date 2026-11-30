import { formatUSD } from "@/domain/money";
import { cn } from "@/lib/utils";

/** Formatted USD with tabular digits. `signed` adds "+" to positive amounts. */
export function Money({ cents, signed, className }: { cents: number; signed?: boolean; className?: string }) {
  const text = signed && cents > 0 ? `+${formatUSD(cents)}` : formatUSD(cents);
  return <span className={cn("tabular-nums", className)}>{text}</span>;
}
