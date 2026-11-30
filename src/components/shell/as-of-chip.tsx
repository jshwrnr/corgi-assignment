"use client";

import { CalendarClock, ChevronsUpDownIcon } from "lucide-react";
import { useState } from "react";
import { DemoClockForm } from "@/components/demo-clock-form";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { type CalendarDate, formatDate } from "@/domain/dates";

/**
 * The demo clock, in the sidebar's foot above the signed-in person. Brokers can click it to move the clock; owners
 * only see the date (with a tooltip on what it means).
 */
export function AsOfMenuItem({ date, isOverride, canChange }: { date: CalendarDate; isOverride: boolean; canChange: boolean }) {
  const [open, setOpen] = useState(false);
  const { isMobile } = useSidebar();
  const label = (
    <>
      <CalendarClock />
      <span className="grid flex-1 text-left leading-tight">
        <span className="truncate font-medium">As of {formatDate(date)}</span>
        <span className="truncate text-xs text-muted-foreground">{isOverride ? "Demo clock" : "Today"}</span>
      </span>
    </>
  );

  if (!canChange) {
    return (
      <SidebarMenuItem>
        <Tooltip>
          <TooltipTrigger asChild>
            <SidebarMenuButton size="lg" className="cursor-default hover:bg-transparent active:bg-transparent">
              {label}
            </SidebarMenuButton>
          </TooltipTrigger>
          <TooltipContent side="right" className="max-w-64">
            {isOverride
              ? "Demo clock is set. The app behaves as if today were this date. Brokers can reset it in Settings."
              : "Today's date. Brokers can move the demo clock in Settings to show changes over time."}
          </TooltipContent>
        </Tooltip>
      </SidebarMenuItem>
    );
  }

  return (
    <SidebarMenuItem>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <SidebarMenuButton
            size="lg"
            aria-label={`As of ${formatDate(date)}. Change demo clock`}
            className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
          >
            {label}
            <ChevronsUpDownIcon className="ml-auto size-4" />
          </SidebarMenuButton>
        </PopoverTrigger>
        <PopoverContent side={isMobile ? "top" : "right"} align="end" sideOffset={4} className="w-80 p-4" onOpenAutoFocus={(e) => e.preventDefault()}>
          <DemoClockForm asOf={date} isOverride={isOverride} compact onSaved={() => setOpen(false)} />
        </PopoverContent>
      </Popover>
    </SidebarMenuItem>
  );
}
