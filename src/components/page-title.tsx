import type { ReactNode } from "react";

/** "Your <orange>Coverage.</orange>" — Corgi-style page heading. */
export function PageTitle({ lead, highlight, description }: { lead?: string; highlight: string; description?: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <h1 className="page-title">
        {lead && <>{lead} </>}
        <span className="text-primary">{highlight}</span>
      </h1>
      {description && <p className="text-sm text-muted-foreground">{description}</p>}
    </div>
  );
}
