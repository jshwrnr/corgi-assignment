import Link from "next/link";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";

/** "Coverage › PL-2026-…" / "Billing › PL-2026-…" on a policy's page; the section goes back to its list of policies. */
export function SectionBreadcrumb({ section, sectionHref, policyNumber, replace }: { section: string; sectionHref: string; policyNumber: string; replace?: boolean }) {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink asChild>
            <Link href={sectionHref} replace={replace}>
              {section}
            </Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>{policyNumber}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
