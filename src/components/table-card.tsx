import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A table in a card, as the Design by Ayelet portal draws them (its Members table): a white card with a faint ring,
 * the table flush to its edges, and the first and last columns inset to line up with the card's padding.
 */
export function TableCard({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10",
        "[&_td:first-child]:pl-4 [&_th:first-child]:pl-4 [&_td:last-child]:pr-4 [&_th:last-child]:pr-4",
        className,
      )}
    >
      {children}
    </div>
  );
}
