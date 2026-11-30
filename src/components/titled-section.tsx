import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";

/**
 * A titled part of a page, as the Design by Ayelet portal lays them out: the title (and an optional line under it)
 * above its card, outside it, with an action at the title's right. `bare` leaves out the card, for what has its own
 * box (a table card). `contentClassName` lays out the card's inside in place of the usual column.
 */
export function TitledSection({
  title,
  description,
  action,
  contentClassName,
  bare = false,
  className,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  contentClassName?: string;
  bare?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={className ?? "flex flex-col gap-3"}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {bare ? (
        children
      ) : (
        <Card>
          <CardContent className={contentClassName ?? "flex flex-col gap-4"}>{children}</CardContent>
        </Card>
      )}
    </section>
  );
}
