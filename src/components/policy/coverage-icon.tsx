import { Car, type LucideIcon, ShieldCheck, ShieldPlus, Wifi } from "lucide-react";
import type { CoverageCode } from "@/domain/types";
import { cn } from "@/lib/utils";

const ICONS: Record<CoverageCode, LucideIcon> = {
  gl: ShieldCheck,
  hnoa: Car,
  cyber: Wifi,
  increased_limits: ShieldPlus,
};

/** A coverage's icon in a round grey tile (dimmed when the coverage was removed). */
export function CoverageIcon({ code, muted, className }: { code: CoverageCode; muted?: boolean; className?: string }) {
  const Icon = ICONS[code];
  return (
    <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full bg-muted", muted && "opacity-50", className)} aria-hidden>
      <Icon className="size-5 text-foreground/80" />
    </span>
  );
}
