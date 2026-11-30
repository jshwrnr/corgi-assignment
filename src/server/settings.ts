import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";
import type { CalendarDate } from "@/domain/dates";

/** "Today" for the business, in US Eastern time (spec §8; documented in DECISIONS.md). */
export function todayInNewYork(now = new Date()): CalendarDate {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** The demo clock: the broker-set as-of date, or today. */
export async function getAsOfDate(): Promise<{ date: CalendarDate; isOverride: boolean }> {
  const [row] = await db.select({ asOfOn: settings.asOfOn }).from(settings).where(eq(settings.id, 1)).limit(1);
  return row?.asOfOn ? { date: row.asOfOn, isOverride: true } : { date: todayInNewYork(), isOverride: false };
}
