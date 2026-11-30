"use client";

import { CalendarClock, ChevronDown } from "lucide-react";
import { useState } from "react";
import { DemoClockForm } from "@/components/demo-clock-form";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { type CalendarDate, formatDate } from "@/domain/dates";
import { cn } from "@/lib/utils";

/** Blue when the demo clock is set (fixed, not the theme's primary, which is near-black); grey when it shows today. */
const chipClass = (isOverride: boolean) =>
  cn("inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm", isOverride ? "bg-[#2563eb]/10 text-[#1d4ed8]" : "bg-muted text-muted-foreground");

/** Header date chip. Brokers can click it to move the demo clock; owners only see the date. */
export function AsOfChip({ date, isOverride, canChange }: { date: CalendarDate; isOverride: boolean; canChange: boolean }) {
  const [open, setOpen] = useState(false);
  const label = (
    <>
      <CalendarClock className="size-4" />
      <span className="hidden sm:inline">As of</span> {formatDate(date)}
    </>
  );

  if (!canChange) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span className={chipClass(isOverride)}>{label}</span>
        </TooltipTrigger>
        <TooltipContent className="max-w-64">
          {isOverride
            ? "Demo clock is set. The app behaves as if today were this date. Brokers can reset it in Settings."
            : "Today's date. Brokers can move the demo clock in Settings to show changes over time."}
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`As of ${formatDate(date)}. Change demo clock`}
          className={cn(
            chipClass(isOverride),
            "cursor-pointer outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
            isOverride ? "hover:bg-[#2563eb]/15 data-[state=open]:bg-[#2563eb]/15" : "hover:bg-accent hover:text-accent-foreground data-[state=open]:bg-accent data-[state=open]:text-accent-foreground",
          )}
        >
          {label}
          <ChevronDown className="size-3.5 opacity-60" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-4" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DemoClockForm asOf={date} isOverride={isOverride} compact onSaved={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}
