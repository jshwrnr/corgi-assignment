import type { LucideIcon } from "lucide-react";
import { TableCell, TableRow } from "@/components/ui/table";

/** The only row of a table with nothing in it yet: the headers stay, with a large icon and a short centered note below them. */
export function EmptyTableRow({ colSpan, icon: Icon, children }: { colSpan: number; icon: LucideIcon; children: React.ReactNode }) {
  return (
    <TableRow className="border-0 hover:bg-transparent">
      <TableCell colSpan={colSpan} className="py-12 text-center text-sm whitespace-normal text-muted-foreground">
        <Icon className="mx-auto mb-3 size-10 text-muted-foreground/60" strokeWidth={1.5} aria-hidden />
        <p className="mx-auto max-w-md">{children}</p>
      </TableCell>
    </TableRow>
  );
}
