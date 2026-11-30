import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A label/value row used in every confirmation preview. */
export function PreviewLine({ label, value, hint, strong, className }: { label: ReactNode; value: ReactNode; hint?: ReactNode; strong?: boolean; className?: string }) {
  return (
    <div className={cn("space-y-0.5", className)}>
      <div className={cn("flex items-baseline justify-between gap-4", strong && "font-medium")}>
        <span>{label}</span>
        <span className="tabular-nums">{value}</span>
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
