import { TableCell, TableRow } from "@/components/ui/table";

/** The only row of a table with nothing in it yet: the headers stay, with a short centered note below them. */
export function EmptyTableRow({ colSpan, children }: { colSpan: number; children: React.ReactNode }) {
  return (
    <TableRow className="border-0 hover:bg-transparent">
      <TableCell colSpan={colSpan} className="h-32 text-center text-sm whitespace-normal text-muted-foreground">
        <p className="mx-auto max-w-md">{children}</p>
      </TableCell>
    </TableRow>
  );
}
