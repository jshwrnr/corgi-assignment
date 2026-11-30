"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { DateInput } from "@/components/date-input";
import { Button } from "@/components/ui/button";
import { addDays, type CalendarDate, formatDate, parseCalendarDate } from "@/domain/dates";
import { setAsOfDateAction } from "@/server/actions/settings";

export function DemoClockForm({ asOf, isOverride }: { asOf: CalendarDate; isOverride: boolean }) {
  const [value, setValue] = useState(asOf);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = (asOfOn: CalendarDate | null) => {
    setError(null);
    startTransition(async () => {
      const res = await setAsOfDateAction({ asOfOn });
      if (!res.ok) return setError(res.error.message);
      toast.success(asOfOn ? `The app now behaves as if today were ${formatDate(asOfOn)}.` : "Back to today.");
      if (asOfOn) setValue(asOfOn);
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-48">
          <label htmlFor="asOf" className="text-sm font-medium">
            As-of date
          </label>
          <DateInput id="asOf" value={value} onChange={(e) => setValue(e.target.value)} className="mt-1.5" />
        </div>
        <Button disabled={pending || !valid || value === asOf} onClick={() => save(value)}>
          Set date
        </Button>
        <Button variant="outline" disabled={pending} onClick={() => save(addDays(asOf, 7))}>
          +1 week
        </Button>
        <Button variant="outline" disabled={pending} onClick={() => save(addDays(asOf, 21))}>
          +3 weeks
        </Button>
        {isOverride && (
          <Button variant="ghost" disabled={pending} onClick={() => save(null)}>
            Reset to today
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
