"use client";

import type { LucideIcon } from "lucide-react";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** A filter or sort menu in a list page's toolbar, after the search box: an icon, then the chosen option. */
export function ToolbarSelect<T extends string>({
  label,
  icon: Icon,
  value,
  onChange,
  options,
}: {
  label: string;
  icon: LucideIcon;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as T)}>
      <SelectTrigger aria-label={label} className="data-[size=default]:h-10">
        <Icon className="text-muted-foreground" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

/** Newest-first / oldest-first, the sort every list toolbar offers. Its icon follows the direction. */
export type DateSort = "newest" | "oldest";
export const DATE_SORTS: { value: DateSort; label: string }[] = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
];

/** The policy filter's value for "every policy" (Radix needs a non-empty value). */
export const ALL = "__all";

/** "All policies" then each policy by number, for a toolbar's policy filter. */
export function policyOptions(rows: { policyId: string; policyNumber: string }[]): { value: string; label: string }[] {
  const byId = new Map(rows.map((r) => [r.policyId, r.policyNumber]));
  const sorted = [...byId].sort((a, b) => a[1].localeCompare(b[1]));
  return [{ value: ALL, label: "All policies" }, ...sorted.map(([value, label]) => ({ value, label }))];
}
