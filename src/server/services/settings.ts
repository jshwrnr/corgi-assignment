import { eq, max } from "drizzle-orm";
import { z } from "zod";
import { customers, ledgerEntries, organizations, policies } from "@/db/schema";
import { type CalendarDate, compareDates, formatDate } from "@/domain/dates";
import { err, ok, type Result } from "@/domain/result";
import { calendarDate, invalidInput } from "@/lib/validation";
import type { SessionUser } from "../auth/session";
import type { AppDb } from "../db-types";

export const setAsOfDateInput = z.object({ asOfOn: calendarDate.nullable() });

/**
 * Moves the broker's organization's demo clock (`null` = back to today). It can't go earlier than the organization's
 * newest ledger entry, otherwise new entries would be dated before old ones and the statement would read out of order.
 * Other organizations keep their own clocks.
 */
export async function setAsOfDate(
  db: AppDb,
  actor: SessionUser,
  raw: z.input<typeof setAsOfDateInput>,
  ctx: { today: CalendarDate },
): Promise<Result<{ asOfOn: CalendarDate | null }>> {
  if (actor.role !== "broker" || !actor.organizationId) return err("forbidden", "Only brokers can change the demo clock.");
  const parsed = setAsOfDateInput.safeParse(raw);
  if (!parsed.success) return invalidInput(parsed.error, "Enter a valid date.");
  const target = parsed.data.asOfOn ?? ctx.today;

  const [row] = await db
    .select({ latest: max(ledgerEntries.effectiveOn) })
    .from(ledgerEntries)
    .innerJoin(policies, eq(policies.id, ledgerEntries.policyId))
    .innerJoin(customers, eq(customers.id, policies.customerId))
    .where(eq(customers.organizationId, actor.organizationId));
  const latest = row?.latest ?? null;
  if (latest && compareDates(target, latest) < 0) {
    return err(
      "clock_before_ledger",
      `Entries already exist up to ${formatDate(latest)}, so the clock can't go back before then. Use Reset demo to start over.`,
    );
  }
  await db.update(organizations).set({ asOfOn: parsed.data.asOfOn }).where(eq(organizations.id, actor.organizationId));
  return ok({ asOfOn: parsed.data.asOfOn });
}
