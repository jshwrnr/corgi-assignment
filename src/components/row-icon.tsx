import type { LucideIcon } from "lucide-react";

/** The round grey tile that starts a list row (a document, a change, a policy) and sets the rows' height. */
export function RowIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted" aria-hidden>
      <Icon className="size-4" />
    </span>
  );
}
