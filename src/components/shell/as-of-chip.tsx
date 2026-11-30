import { CalendarClock } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { type CalendarDate, formatDate } from "@/domain/dates";
import { cn } from "@/lib/utils";

export function AsOfChip({ date, isOverride }: { date: CalendarDate; isOverride: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm",
            isOverride ? "bg-primary/10 text-[#cc4a00]" : "bg-muted text-muted-foreground",
          )}
        >
          <CalendarClock className="size-4" />
          <span className="hidden sm:inline">As of</span> {formatDate(date)}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">
        {isOverride
          ? "Demo clock is set. The app behaves as if today were this date. Brokers can reset it in Settings."
          : "Today's date. Brokers can move the demo clock in Settings to show changes over time."}
      </TooltipContent>
    </Tooltip>
  );
}
