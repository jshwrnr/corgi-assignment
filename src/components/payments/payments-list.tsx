import { CreditCard } from "lucide-react";
import { EmptyTableRow } from "@/components/empty-table-row";
import { Money } from "@/components/money";
import { TableCard } from "@/components/table-card";
import { TitledSection } from "@/components/titled-section";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { PaymentView } from "@/server/services/policy-view";
import { PaymentStatusBadge } from "./payment-status-badge";

const when = (iso: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

/** Every payment attempt and refund, including pending and failed ones (which never touch the balance). */
export function PaymentsList({ payments }: { payments: PaymentView[] }) {
  return (
    <TitledSection title="Payments & refunds" description="Processed by Stripe (test mode). Only paid and refunded amounts change the balance.">
      <TableCard variant="plain">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Recorded</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Amount</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {payments.length === 0 && (
              <EmptyTableRow colSpan={4} icon={CreditCard}>
                No payments yet. Payments and refunds through Stripe show up here, with their status.
              </EmptyTableRow>
            )}
            {payments.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="align-top text-muted-foreground">{when(p.createdAt)}</TableCell>
                <TableCell className="align-top whitespace-normal">
                  <p>{p.direction === "in" ? "Payment" : "Refund"}</p>
                  {/* The Stripe reference when there is one; why a payment failed is in the Failed badge's tooltip. */}
                  {(p.stripeRefundId ?? p.stripePaymentIntentId ?? p.status !== "failed") && (
                    <p className="font-mono text-xs text-muted-foreground">{p.stripeRefundId ?? p.stripePaymentIntentId ?? "Waiting for Stripe"}</p>
                  )}
                </TableCell>
                <TableCell className="align-top">
                  <PaymentStatusBadge status={p.status} direction={p.direction} failureReason={p.failureReason} />
                </TableCell>
                <TableCell className="text-right align-top">
                  <Money cents={p.direction === "in" ? p.amountCents : -p.amountCents} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCard>
    </TitledSection>
  );
}
