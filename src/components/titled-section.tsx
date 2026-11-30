import type { ReactNode } from "react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * A titled part of a page: a card with its title (and an optional line under it) at the top inside it, an action at
 * the title's right, and the content below, inside the card's padding (a table goes in its own bordered TableCard).
 * `contentClassName` lays out the card's inside in place of the usual column.
 */
export function TitledSection({
  title,
  description,
  action,
  contentClassName,
  className,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  contentClassName?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card className={className}>
      <CardHeader className={cn(!description && "items-center")}>
        <CardTitle className="text-base font-semibold">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      <CardContent className={contentClassName ?? "flex flex-col gap-4"}>{children}</CardContent>
    </Card>
  );
}
