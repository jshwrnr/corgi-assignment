import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";

/** Nothing here yet, as the Design by Ayelet portal shows it: an outlined box with an icon tile, title and a line of copy. */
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
    <Empty className="border bg-card">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {(action || footnote) && (
        <EmptyContent>
          {action}
          {footnote && <p className="text-xs text-muted-foreground">{footnote}</p>}
        </EmptyContent>
      )}
    </Empty>
  );
}
