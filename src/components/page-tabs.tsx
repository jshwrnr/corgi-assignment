import Link from "next/link";
import { cn } from "@/lib/utils";

export type PageTab = { href: string; label: string; current: boolean };

/**
 * Links between the parts of a page, as tabs on a grey track as wide as the tabs (the Design by Ayelet portal's
 * `PageTabs`). `replace` swaps history instead of pushing (inside the "View as customer" modal).
 */
export function PageTabs({ label, tabs, replace }: { label: string; tabs: PageTab[]; replace?: boolean }) {
  return (
    <nav aria-label={label} className="flex w-fit max-w-full flex-wrap gap-1 rounded-lg bg-muted p-1">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          replace={replace}
          aria-current={tab.current ? "page" : undefined}
          className={cn(
            "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
            tab.current && "bg-background text-foreground shadow-sm",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
