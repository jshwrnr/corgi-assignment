import * as React from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Native date input: its value is already a plain `YYYY-MM-DD` calendar date, with no time-zone shifts. */
export const DateInput = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(function DateInput({ className, ...props }, ref) {
  return <Input ref={ref} type="date" className={cn("w-full tabular-nums", className)} {...props} />;
});
