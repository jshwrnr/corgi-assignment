import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A table in a card, as the Design by Ayelet portal draws them (its Members table): a white card with a faint ring,
 * the table flush to its edges, and the first and last columns inset so the content doesn't touch the edges.
 * `plain` is for a table that already sits inside a card (a TitledSection): the same insets, without a ring of its own and with smaller rounded corners.
 */
export function TableCard({ variant = "outline", className, children }: { variant?: "outline" | "plain"; className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        "overflow-hidden [&_td:first-child]:pl-4 [&_th:first-child]:pl-4 [&_td:last-child]:pr-4 [&_th:last-child]:pr-4",
        variant === "outline" ? "rounded-xl bg-card ring-1 ring-foreground/10" : "rounded-md",
        className,
      )}
    >
      {children}
    </div>
  );
}
