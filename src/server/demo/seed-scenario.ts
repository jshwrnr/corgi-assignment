import { and, eq, inArray, like, max, sql } from "drizzle-orm";
import {
  coverageLines,
  customerMembers,
  customers,
  integrationEvents,
  ledgerEntries,
  organizationMembers,
  organizations,
  payments,
  policies,
  policyEvents,
  settings,
  users,
} from "@/db/schema";
import type { CalendarDate } from "@/domain/dates";
import { err, ok, type Result } from "@/domain/result";
import { DEMO_ACCOUNTS, DEMO_AS_OF, DEMO_CUSTOMERS, DEMO_ORGANIZATION } from "@/lib/demo-accounts";
import { isMember } from "../auth/access";
import { hashPassword } from "../auth/password";
import type { SessionUser } from "../auth/session";
import type { AppDb } from "../db-types";
import { cancelPolicy } from "../services/cancellation";
import { startCheckout } from "../services/checkout";
import { addEndorsement } from "../services/endorsements";
import { issuePolicy } from "../services/policies";
import { refundCredit } from "../services/refunds";
import { handleStripeEvent } from "../services/stripe-events";
import { seedGateway } from "../stripe/seed-gateway";

/**
 * Seeded payments go through the same webhook handler as real ones, but no Stripe call is made:
 * every id is marked `seed` so it can't be mistaken for live Stripe evidence.
 */
const key = () => crypto.randomUUID();

function must<T>(r: Result<T>, what: string): T {
  if (!r.ok) throw new Error(`Seeding failed at "${what}": ${r.error.code} ${r.error.message}`);
  return r.value;
}

async function lastPayment(db: AppDb, policyId: string) {
  const [p] = await db
    .select()
    .from(payments)
    .where(and(eq(payments.policyId, policyId), eq(payments.status, "pending")));
  if (!p?.stripeCheckoutSessionId) throw new Error("Seeding failed: no pending checkout");
  return p;
}

async function seededCheckoutEvent(db: AppDb, owner: SessionUser, policyId: string, asOf: CalendarDate, outcome: "paid" | "declined") {
  must(await startCheckout(db, seedGateway, owner, { policyId, idempotencyKey: key() }, { origin: "" }), "checkout");
  const p = await lastPayment(db, policyId);
  const pi = `pi_seed_${crypto.randomUUID().slice(0, 8)}`;
  const metadata = { paymentId: p.id, policyId };
  const event =
    outcome === "paid"
      ? { id: `evt_seed_${key()}`, type: "checkout.session.completed", data: { object: { id: p.stripeCheckoutSessionId, payment_status: "paid", payment_intent: pi, metadata } } }
      : { id: `evt_seed_${key()}`, type: "payment_intent.payment_failed", data: { object: { id: pi, metadata, last_payment_error: { message: "Your card was declined." } } } };
  await handleStripeEvent(db, event, { asOf });
  // Payment rows carry the seeded date (not the moment Reset ran), so the payments list matches the statement.
  const when = new Date(`${asOf}T15:00:00Z`);
  await db.update(payments).set({ createdAt: when, ...(outcome === "paid" ? { succeededAt: when } : {}) }).where(eq(payments.id, p.id));
}

/** Makes sure the demo organization exists and `brokerUserId` is a member of it. Safe to run again. */
export async function ensureDemoOrganization(db: AppDb, brokerUserId: string): Promise<void> {
  await db.insert(organizations).values({ id: DEMO_ORGANIZATION.id, name: DEMO_ORGANIZATION.name }).onConflictDoNothing();
  await db.insert(organizationMembers).values({ organizationId: DEMO_ORGANIZATION.id, userId: brokerUserId }).onConflictDoNothing();
}

/** The three demo businesses (spec §8.1) in the demo organization, built through the real services. */
export async function seedDemo(db: AppDb, seedingBroker: SessionUser): Promise<void> {
  await ensureDemoOrganization(db, seedingBroker.userId);
  const broker: SessionUser = { ...seedingBroker, organizationId: DEMO_ORGANIZATION.id };
  const passwordHash = await hashPassword(DEMO_ACCOUNTS[1].password);
  const owners: Record<string, SessionUser> = {};
  const customerIds: Record<string, string> = {};
  for (const c of DEMO_CUSTOMERS) {
    const [row] = await db
      .insert(customers)
      .values({ organizationId: DEMO_ORGANIZATION.id, businessName: c.businessName, contactName: c.contactName, email: c.email })
      .returning({ id: customers.id });
    const [u] = await db
      .insert(users)
      .values({ email: c.email, name: c.contactName, role: "owner", customerId: row!.id, passwordHash })
      .returning();
    await db.insert(customerMembers).values({ customerId: row!.id, userId: u!.id });
    customerIds[c.key] = row!.id;
    owners[c.key] = { userId: u!.id, role: "owner", customerId: row!.id, organizationId: null, name: u!.name, email: u!.email };
  }

  // 1. Maple & Rye — the debrief: GL paid, Cyber from Nov 1 paid; three weeks later, not yet corrected.
  const maple = must(await issuePolicy(db, broker, { customerId: customerIds.maple!, startOn: "2026-10-01", endOn: "2027-10-01", addOns: [], idempotencyKey: key() }, { asOf: "2026-10-01" }), "maple issue");
  await seededCheckoutEvent(db, owners.maple!, maple.policyId, "2026-10-01", "paid");
  must(await addEndorsement(db, broker, { policyId: maple.policyId, coverageCode: "cyber", effectiveOn: "2026-11-01", expectedChargeCents: 109808, idempotencyKey: key() }, { asOf: "2026-11-01" }), "maple cyber");
  await seededCheckoutEvent(db, owners.maple!, maple.policyId, "2026-11-01", "paid");

  // 2. Brightside — card declined, premium still due.
  const bright = must(await issuePolicy(db, broker, { customerId: customerIds.brightside!, startOn: "2026-10-01", endOn: "2027-10-01", addOns: [], idempotencyKey: key() }, { asOf: "2026-10-01" }), "brightside issue");
  await seededCheckoutEvent(db, owners.brightside!, bright.policyId, "2026-10-02", "declined");

  // 3. Harbor Point — paid, then cancelled from Jan 1 with the unearned premium refunded.
  const harbor = must(await issuePolicy(db, broker, { customerId: customerIds.harbor!, startOn: "2026-10-01", endOn: "2027-10-01", addOns: ["hnoa"], idempotencyKey: key() }, { asOf: "2026-10-01" }), "harbor issue");
  await seededCheckoutEvent(db, owners.harbor!, harbor.policyId, "2026-10-01", "paid");
  const cancelled = must(await cancelPolicy(db, broker, { policyId: harbor.policyId, cancelOn: "2027-01-01", reason: "Studio moved to a new owner; new policy written", expectedTotalCreditCents: 134630 + 31414, idempotencyKey: key() }, { asOf: "2026-11-15" }), "harbor cancel");
  must(await refundCredit(db, seedGateway, broker, { policyId: harbor.policyId, expectedCreditCents: cancelled.refundDueCents, idempotencyKey: key() }, { asOf: "2026-11-15" }), "harbor refund");

  // The demo clock is shared by every organization. It goes back to the debrief date, but never before an entry another
  // organization already has, or their next entry would be dated before their last one (the settings page guards the same).
  const [newest] = await db.select({ on: max(ledgerEntries.effectiveOn) }).from(ledgerEntries);
  const asOfOn = newest?.on && newest.on > DEMO_AS_OF ? newest.on : DEMO_AS_OF;
  await db.insert(settings).values({ id: 1, asOfOn }).onConflictDoUpdate({ target: settings.id, set: { asOfOn, updatedAt: new Date() } });
}

/**
 * Broker-only, for members of the demo organization: wipe its customers and policies (keeping the integration log)
 * and seed its three businesses again. Other organizations and their data are untouched.
 */
export async function resetDemo(db: AppDb, actor: SessionUser): Promise<Result<{ seeded: true }>> {
  if (actor.role !== "broker" || !(await isMember(db, actor.userId, DEMO_ORGANIZATION.id))) {
    return err("forbidden", `Only members of ${DEMO_ORGANIZATION.name} can reset its demo businesses.`);
  }
  // One transaction: either the whole demo is rebuilt or nothing changes. The advisory lock stops two resets interleaving.
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(74210)`);
    const demoCustomers = tx.select({ id: customers.id }).from(customers).where(eq(customers.organizationId, DEMO_ORGANIZATION.id));
    const demoPolicies = tx.select({ id: policies.id }).from(policies).where(inArray(policies.customerId, demoCustomers));
    await tx.delete(ledgerEntries).where(inArray(ledgerEntries.policyId, demoPolicies));
    await tx.delete(payments).where(inArray(payments.policyId, demoPolicies));
    await tx.delete(policyEvents).where(inArray(policyEvents.policyId, demoPolicies));
    await tx.delete(coverageLines).where(inArray(coverageLines.policyId, demoPolicies));
    await tx.delete(policies).where(inArray(policies.customerId, demoCustomers));
    await tx.delete(users).where(and(eq(users.role, "owner"), inArray(users.customerId, demoCustomers)));
    await tx.delete(customers).where(eq(customers.organizationId, DEMO_ORGANIZATION.id));
    // Seeded (fake) Stripe events are noise; real Stripe and Resend events stay as evidence.
    await tx
      .delete(integrationEvents)
      .where(and(eq(integrationEvents.organizationId, DEMO_ORGANIZATION.id), like(integrationEvents.eventId, "evt\\_seed\\_%")));
    await tx.update(settings).set({ asOfOn: null });
    await seedDemo(tx as unknown as AppDb, actor);
  });
  return ok({ seeded: true });
}
