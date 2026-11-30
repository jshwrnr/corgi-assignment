"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** Sections of the customer's portal; a tab stays highlighted on its policy sub-pages (`/coverage/[policyId]`). */
export function ViewTabs({ basePath, replace }: { basePath: string; replace?: boolean }) {
  const pathname = usePathname();
  const tabs = [
    { label: "Coverage", href: `${basePath}/coverage` },
    { label: "Billing", href: `${basePath}/billing` },
    { label: "Endorsements", href: `${basePath}/endorsements` },
    { label: "Documents", href: `${basePath}/documents` },
  ];
  return (
    <nav className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-card p-1 text-sm whitespace-nowrap">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          replace={replace}
          className={cn("rounded-full px-4 py-1.5", pathname === t.href || pathname.startsWith(`${t.href}/`) ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
