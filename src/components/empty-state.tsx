import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** White card, round gray icon chip, bold title, muted copy, optional pill CTA and footnote (spec §10). */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  footnote,
}: {
  icon: LucideIcon;
  title: string;
  description: ReactNode;
  action?: ReactNode;
  footnote?: ReactNode;
}) {
  return (
    <div className="flex gap-4 rounded-2xl bg-card p-6">
      <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
        <Icon className="size-5 text-foreground/80" />
      </div>
      <div className="space-y-1.5">
        <p className="font-medium">{title}</p>
        <div className="max-w-lg text-sm text-muted-foreground">{description}</div>
        {action && <div className="pt-2">{action}</div>}
        {footnote && <p className="pt-1 text-xs text-muted-foreground">{footnote}</p>}
      </div>
    </div>
  );
}
