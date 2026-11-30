import { Money } from "@/components/money";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/domain/dates";
import { buildStatement } from "@/domain/statement";
import type { LedgerEntry } from "@/domain/types";
import { cn } from "@/lib/utils";

/** Plain ledger with running balance. The grouped, expandable statement arrives with the policyholder views. */
export function LedgerTable({ entries }: { entries: LedgerEntry[] }) {
  const rows = buildStatement(entries);
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Date</TableHead>
          <TableHead>Description</TableHead>
          <TableHead className="text-right">Amount</TableHead>
          <TableHead className="text-right">Balance</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ entry, runningBalanceCents, isReversed }) => (
          <TableRow key={entry.id}>
            <TableCell className="align-top tabular-nums text-muted-foreground">{formatDate(entry.effectiveOn)}</TableCell>
            <TableCell className="whitespace-normal">
              <p className={cn("font-medium", isReversed && "text-muted-foreground line-through")}>{entry.explanation.label}</p>
              <p className="text-xs text-muted-foreground">{entry.explanation.text}</p>
            </TableCell>
            <TableCell className={cn("text-right align-top", isReversed && "text-muted-foreground line-through")}>
              <Money cents={entry.amountCents} />
            </TableCell>
            <TableCell className="text-right align-top">
              <Money cents={runningBalanceCents} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
