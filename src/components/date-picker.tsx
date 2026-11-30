"use client";

import { CalendarIcon } from "lucide-react";
import { useState } from "react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { type CalendarDate, formatDate, parseCalendarDate } from "@/domain/dates";
import { cn } from "@/lib/utils";

// Calendar dates are plain `YYYY-MM-DD` strings. The calendar works in local `Date`s,
// so convert through local midnight to avoid any time-zone shift.
const toLocalDate = (d: CalendarDate) => new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
const fromLocalDate = (d: Date): CalendarDate =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const isValid = (d: string | undefined): d is CalendarDate => {
  if (!d) return false;
  try {
    parseCalendarDate(d);
    return true;
  } catch {
    return false;
  }
};

export interface DatePickerProps {
  id?: string;
  value: CalendarDate;
  onChange: (value: CalendarDate) => void;
  /** Earliest selectable day, inclusive. */
  min?: CalendarDate;
  /** Latest selectable day, inclusive. */
  max?: CalendarDate;
  disabled?: boolean;
  className?: string;
}

/** shadcn date picker (Popover + Calendar) over a plain calendar date. */
export function DatePicker({ id, value, onChange, min, max, disabled, className }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const selected = isValid(value) ? toLocalDate(value) : undefined;
  const bounds = [...(isValid(min) ? [{ before: toLocalDate(min) }] : []), ...(isValid(max) ? [{ after: toLocalDate(max) }] : [])];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          className={cn(
            "flex h-8 w-full items-center justify-between gap-1.5 rounded-lg border border-input bg-transparent pr-2 pl-2.5 text-sm whitespace-nowrap tabular-nums transition-colors outline-none select-none hover:bg-muted/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-[state=open]:border-ring dark:bg-input/30",
            !selected && "text-muted-foreground",
            className,
          )}
        >
          {selected ? formatDate(value) : "Pick a date"}
          <CalendarIcon className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected}
          disabled={bounds}
          onSelect={(d) => {
            if (!d) return;
            onChange(fromLocalDate(d));
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
