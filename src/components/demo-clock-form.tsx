"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { DatePicker } from "@/components/date-picker";
import { Button } from "@/components/ui/button";
import { addDays, type CalendarDate, formatDate, parseCalendarDate } from "@/domain/dates";
import { UNKNOWN_SAVE_ERROR } from "@/lib/dialog-errors";
import { cn } from "@/lib/utils";
import { setAsOfDateAction } from "@/server/actions/settings";

/** Moves the demo clock. `compact` is the stacked layout used in the header dropdown. */
export function DemoClockForm({ asOf, isOverride, compact = false, onSaved }: { asOf: CalendarDate; isOverride: boolean; compact?: boolean; onSaved?: () => void }) {
  const [value, setValue] = useState(asOf);
  // Follow the clock when it changes elsewhere (Reset to today, the header chip, Reset demo).
  const [shownAsOf, setShownAsOf] = useState(asOf);
  if (asOf !== shownAsOf) {
    setShownAsOf(asOf);
    setValue(asOf);
  }
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = (asOfOn: CalendarDate | null) => {
    setError(null);
    startTransition(async () => {
      try {
        const res = await setAsOfDateAction({ asOfOn });
        if (!res.ok) return setError(res.error.message);
        toast.success(asOfOn ? `The app now behaves as if today were ${formatDate(asOfOn)}.` : "The date has been reset.");
        if (asOfOn) setValue(asOfOn);
        onSaved?.();
      } catch {
        setError(UNKNOWN_SAVE_ERROR);
      }
    });
  };

  const valid = (() => {
    try {
      parseCalendarDate(value);
      return true;
    } catch {
      return false;
    }
  })();

  const setButton = (
    <Button disabled={pending || !valid || value === asOf} onClick={() => save(value)}>
      Set date
    </Button>
  );
  const shortcuts = (
    <>
      <Button variant="outline" disabled={pending} onClick={() => save(addDays(asOf, 7))} className={cn(compact && "flex-1")}>
        +1 week
      </Button>
      <Button variant="outline" disabled={pending} onClick={() => save(addDays(asOf, 21))} className={cn(compact && "flex-1")}>
        +3 weeks
      </Button>
    </>
  );
  const reset = isOverride && (
    <Button variant="ghost" disabled={pending} onClick={() => save(null)}>
      Reset to today
    </Button>
  );

  return (
    <div className={compact ? "space-y-3" : "space-y-4"}>
      {compact ? (
        <>
          <div>
            <label htmlFor="asOf-compact" className="text-sm font-medium">
              Demo clock
            </label>
            <p className="text-xs text-muted-foreground">New ledger entries are dated with this clock. Premiums always come from coverage dates.</p>
          </div>
          <div className="flex gap-2">
            <DatePicker id="asOf-compact" value={value} onChange={setValue} />
            {setButton}
          </div>
          <div className="flex gap-2">{shortcuts}</div>
          {reset && <div className="flex">{reset}</div>}
        </>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-48">
            <label htmlFor="asOf" className="text-sm font-medium">
              As-of date
            </label>
            <DatePicker id="asOf" value={value} onChange={setValue} className="mt-1.5" />
          </div>
          {setButton}
          {shortcuts}
          {reset}
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
