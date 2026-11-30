"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

export function ViewTabs({ basePath }: { basePath: string }) {
  const pathname = usePathname();
  const policy = useSearchParams().get("policy");
  const tabs = [
    { label: "Coverage", href: `${basePath}/coverage` },
    { label: "Billing", href: `${basePath}/billing` },
    { label: "Endorsements", href: `${basePath}/endorsements` },
    { label: "Documents", href: `${basePath}/documents` },
  ];
  return (
    <nav className="flex gap-1 overflow-x-auto rounded-full bg-card p-1 text-sm whitespace-nowrap">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={policy ? `${t.href}?policy=${policy}` : t.href}
          className={cn("rounded-full px-4 py-1.5", pathname === t.href ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
