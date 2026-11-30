import type { ReactNode } from "react";

/** Page heading: a plain title with an optional muted description. */
export function PageTitle({ title, description }: { title: string; description?: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <h1 className="page-title">{title}</h1>
      {description && <p className="text-sm text-muted-foreground">{description}</p>}
    </div>
  );
}
