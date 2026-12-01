import { eq } from "drizzle-orm";
import { db } from "@/db";
import { customers, organizations, policies } from "@/db/schema";
import type { CalendarDate } from "@/domain/dates";
import type { SessionUser } from "./auth/session";

/** "Today" for the business, in US Eastern time (spec §8; documented in DECISIONS.md). */
export function todayInNewYork(now = new Date()): CalendarDate {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** An organization's demo clock: the as-of date its brokers set, or today (also when there's no organization). */
export async function getAsOfDate(organizationId: string | null): Promise<{ date: CalendarDate; isOverride: boolean }> {
  const [row] = organizationId ? await db.select({ asOfOn: organizations.asOfOn }).from(organizations).where(eq(organizations.id, organizationId)).limit(1) : [];
  return row?.asOfOn ? { date: row.asOfOn, isOverride: true } : { date: todayInNewYork(), isOverride: false };
}

/** The clock a signed-in user works by: their organization's, or for a policyholder, their broker's. */
export async function getAsOfDateFor(user: SessionUser): Promise<{ date: CalendarDate; isOverride: boolean }> {
  if (user.role === "broker") return getAsOfDate(user.organizationId);
  const [c] = user.customerId ? await db.select({ organizationId: customers.organizationId }).from(customers).where(eq(customers.id, user.customerId)).limit(1) : [];
  return getAsOfDate(c?.organizationId ?? null);
}

/** The clock a policy's money moves by (Stripe webhooks): its organization's. Today when the policy is unknown. */
export async function getAsOfDateForPolicy(policyId: string | null): Promise<{ date: CalendarDate; isOverride: boolean }> {
  const [c] = policyId
    ? await db.select({ organizationId: customers.organizationId }).from(policies).innerJoin(customers, eq(customers.id, policies.customerId)).where(eq(policies.id, policyId)).limit(1)
    : [];
  return getAsOfDate(c?.organizationId ?? null);
}
