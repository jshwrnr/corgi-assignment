import { max } from "drizzle-orm";
import { z } from "zod";
import { ledgerEntries, settings } from "@/db/schema";
import { type CalendarDate, compareDates, formatDate } from "@/domain/dates";
import { err, ok, type Result } from "@/domain/result";
import { calendarDate } from "@/lib/validation";
import type { SessionUser } from "../auth/session";
import type { AppDb } from "../db-types";

export const setAsOfDateInput = z.object({ asOfOn: calendarDate.nullable() });

/**
 * Moves the demo clock (`null` = back to today). It can't go earlier than the newest ledger entry,
 * otherwise new entries would be dated before old ones and the statement would read out of order.
 */
export async function setAsOfDate(
  db: AppDb,
  actor: SessionUser,
  raw: z.input<typeof setAsOfDateInput>,
  ctx: { today: CalendarDate },
): Promise<Result<{ asOfOn: CalendarDate | null }>> {
  if (actor.role !== "broker") return err("forbidden", "Only brokers can change the demo clock.");
  const parsed = setAsOfDateInput.safeParse(raw);
  if (!parsed.success) return err("invalid_input", parsed.error.issues[0]?.message ?? "Enter a valid date.");
  const target = parsed.data.asOfOn ?? ctx.today;

  const [row] = await db.select({ latest: max(ledgerEntries.effectiveOn) }).from(ledgerEntries);
  const latest = row?.latest ?? null;
  if (latest && compareDates(target, latest) < 0) {
    return err(
      "clock_before_ledger",
      `Entries already exist up to ${formatDate(latest)}, so the clock can't go back before then. Use Reset demo to start over.`,
    );
  }
  await db
    .insert(settings)
    .values({ id: 1, asOfOn: parsed.data.asOfOn })
    .onConflictDoUpdate({ target: settings.id, set: { asOfOn: parsed.data.asOfOn, updatedAt: new Date() } });
  return ok({ asOfOn: parsed.data.asOfOn });
}
