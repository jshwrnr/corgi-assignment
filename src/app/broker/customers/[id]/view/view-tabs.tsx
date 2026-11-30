"use client";

import { usePathname } from "next/navigation";
import { PageTabs } from "@/components/page-tabs";

/** Sections of the customer's portal; a tab stays current on its policy sub-pages (`/coverage/[policyId]`). */
export function ViewTabs({ basePath, replace }: { basePath: string; replace?: boolean }) {
  const pathname = usePathname();
  const tabs = ["Coverage", "Billing", "Endorsements", "Documents"].map((label) => {
    const href = `${basePath}/${label.toLowerCase()}`;
    return { label, href, current: pathname === href || pathname.startsWith(`${href}/`) };
  });
  return <PageTabs label="Customer's portal" tabs={tabs} replace={replace} />;
}
