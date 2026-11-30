"use client";

import { SearchIcon } from "lucide-react";
import { Input } from "@/components/ui/input";

/** The search box that starts a list page's toolbar, taking the room the other controls leave (as in the DbA portal). */
export function SearchField({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <div className="relative min-w-56 flex-1">
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={`${label}…`} aria-label={label} className="h-10 bg-card pl-9" />
    </div>
  );
}
