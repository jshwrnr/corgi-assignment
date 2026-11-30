import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { customerMembers, customers, integrationEvents, organizationMembers, users } from "@/db/schema";
import { DEMO_ORGANIZATION } from "@/lib/demo-accounts";
import type { SessionUser } from "../auth/session";
import { sessionStillValid } from "../auth/session-check";
import { resetDemo, seedDemo } from "../demo/seed-scenario";
import { handleStripeEvent } from "./stripe-events";
import { createTestDb } from "../test-db";
import { cancelPolicy } from "./cancellation";
import { createCustomer, listCustomers } from "./customers";
import { addEndorsement } from "./endorsements";
import { listCustomerEmails, listIntegrationEvents } from "./evidence";
import { addCustomer } from "./fixtures";
import { createOrganization, listOrganizations, switchOrganization } from "./organizations";
import { issuePolicy, listPolicies } from "./policies";
import { getPolicyView } from "./policy-view";
import { getCustomerPortal } from "./portal";

/** The test broker in the demo organization with one issued policy, plus the same broker moved into a new, empty organization. */
async function twoOrganizations() {
  const { db, broker } = await createTestDb();
  const customerId = await addCustomer(db, broker);
  const issued = await issuePolicy(db, broker, { customerId, startOn: "2026-10-01", endOn: "2027-10-01", addOns: [], idempotencyKey: crypto.randomUUID() }, { asOf: "2026-10-01" });
  if (!issued.ok) throw new Error(issued.error.code);
  const created = await createOrganization(db, broker, { name: "Northwind Brokers", idempotencyKey: crypto.randomUUID() });
  if (!created.ok) throw new Error(created.error.code);
  const elsewhere: SessionUser = { ...broker, organizationId: created.value.id };
  return { db, broker, elsewhere, customerId, policyId: issued.value.policyId, newOrgId: created.value.id };
}

test("creating an organization makes the broker a member; it starts with no customers or policies", async () => {
  const { db, broker, elsewhere } = await twoOrganizations();
  expect((await listOrganizations(db, broker)).map((o) => o.name)).toEqual([DEMO_ORGANIZATION.name, "Northwind Brokers"]);
  expect(await listCustomers(db, elsewhere)).toEqual([]);
  expect(await listPolicies(db, elsewhere)).toEqual([]);
  expect(await listCustomers(db, broker)).toHaveLength(1);
});

test("the same idempotency key creates one organization", async () => {
  const { db, broker } = await createTestDb();
  const input = { name: "Northwind Brokers", idempotencyKey: crypto.randomUUID() };
  const a = await createOrganization(db, broker, input);
  const b = await createOrganization(db, broker, input);
  expect(b).toEqual(a);
  expect(await listOrganizations(db, broker)).toHaveLength(2);
});

test("names are trimmed and checked", async () => {
  const { db, broker } = await createTestDb();
  expect(await createOrganization(db, broker, { name: " x ", idempotencyKey: crypto.randomUUID() })).toMatchObject({ ok: false, error: { code: "invalid_input" } });
  expect(await createOrganization(db, broker, { name: "  Northwind  ", idempotencyKey: crypto.randomUUID() })).toMatchObject({ ok: true, value: { name: "Northwind" } });
});

/** A policyholder account for a business the test broker insures, a member of it like the seed makes them. */
async function policyholder() {
  const { db, broker } = await createTestDb();
  const customerId = await addCustomer(db, broker);
  const [u] = await db.insert(users).values({ email: "ava@test.test", name: "Ava Chen", role: "owner", customerId, passwordHash: "x" }).returning();
  await db.insert(customerMembers).values({ customerId, userId: u!.id });
  const owner: SessionUser = { userId: u!.id, role: "owner", customerId, organizationId: null, name: u!.name, email: u!.email };
  return { db, broker, owner, customerId };
}

test("a policyholder's new organization is a business under the same brokerage, with them as its member", async () => {
  const { db, broker, owner } = await policyholder();
  const created = await createOrganization(db, owner, { name: "Brightside Roastery", idempotencyKey: crypto.randomUUID() });
  if (!created.ok) throw new Error(created.error.code);
  expect((await listOrganizations(db, owner)).map((o) => o.name)).toEqual(["Brightside Coffee Co.", "Brightside Roastery"]);
  // Their broker sees it, with the policyholder as its contact, and can insure it.
  const theirs = (await listCustomers(db, broker)).find((c) => c.id === created.value.id);
  expect(theirs).toMatchObject({ businessName: "Brightside Roastery", contactName: "Ava Chen", email: "ava@test.test" });
  expect(await issuePolicy(db, broker, { customerId: created.value.id, startOn: "2026-10-01", endOn: "2027-10-01", addOns: [], idempotencyKey: crypto.randomUUID() }, { asOf: "2026-10-01" })).toMatchObject({ ok: true });
});

test("a policyholder switches only between their businesses, and each shows only its own policies", async () => {
  const { db, broker, owner, customerId } = await policyholder();
  await issuePolicy(db, broker, { customerId, startOn: "2026-10-01", endOn: "2027-10-01", addOns: [], idempotencyKey: crypto.randomUUID() }, { asOf: "2026-10-01" });
  const created = await createOrganization(db, owner, { name: "Brightside Roastery", idempotencyKey: crypto.randomUUID() });
  if (!created.ok) throw new Error(created.error.code);

  const moved = await switchOrganization(db, owner, created.value.id);
  if (!moved.ok) throw new Error(moved.error.code);
  expect(moved.value).toMatchObject({ customerId: created.value.id, organizationId: null });
  expect(await sessionStillValid(db, moved.value)).toBe(true);
  expect(await listPolicies(db, moved.value)).toEqual([]);
  expect(await listPolicies(db, owner)).toHaveLength(1);

  // Another business, even one with the same brokerage, isn't theirs to open.
  const stranger = await addCustomer(db, broker, "Fern Florist");
  expect(await switchOrganization(db, owner, stranger)).toMatchObject({ ok: false, error: { code: "not_a_member" } });
  expect(await sessionStillValid(db, { ...owner, customerId: stranger })).toBe(false);
  // A broker can't use a policyholder's business as an organization, nor the other way round.
  expect(await switchOrganization(db, broker, customerId)).toMatchObject({ ok: false, error: { code: "not_a_member" } });
  expect(await switchOrganization(db, owner, DEMO_ORGANIZATION.id)).toMatchObject({ ok: false, error: { code: "not_a_member" } });
});

test("a policyholder can only start a business from one they belong to", async () => {
  const { db, owner } = await policyholder();
  const outsider: SessionUser = { ...owner, customerId: crypto.randomUUID() };
  expect(await createOrganization(db, outsider, { name: "Northwind", idempotencyKey: crypto.randomUUID() })).toMatchObject({ ok: false, error: { code: "forbidden" } });
});

test("a broker can't see another organization's customers, policies or emails", async () => {
  const { db, elsewhere, customerId, policyId } = await twoOrganizations();
  expect(await getPolicyView(db, elsewhere, policyId)).toBeNull();
  expect(await getCustomerPortal(db, elsewhere, customerId)).toBeNull();
  expect(await listCustomerEmails(db, elsewhere, customerId)).toEqual([]);
});

test("a broker can't change another organization's policies or customers", async () => {
  const { db, elsewhere, customerId, policyId } = await twoOrganizations();
  const asOf = { asOf: "2026-11-01" };
  expect(await issuePolicy(db, elsewhere, { customerId, startOn: "2026-10-01", endOn: "2027-10-01", addOns: [], idempotencyKey: crypto.randomUUID() }, asOf)).toMatchObject({
    ok: false,
    error: { code: "customer_not_found" },
  });
  expect(await addEndorsement(db, elsewhere, { policyId, coverageCode: "cyber", effectiveOn: "2026-11-01", expectedChargeCents: 109808, idempotencyKey: crypto.randomUUID() }, asOf)).toMatchObject({
    ok: false,
    error: { code: "policy_not_found" },
  });
  expect(await cancelPolicy(db, elsewhere, { policyId, cancelOn: "2027-01-01", reason: "Not ours to cancel", expectedTotalCreditCents: 0, idempotencyKey: crypto.randomUUID() }, asOf)).toMatchObject({
    ok: false,
    error: { code: "policy_not_found" },
  });
});

test("a customer created in an organization belongs to it", async () => {
  const { db, elsewhere, newOrgId } = await twoOrganizations();
  const r = await createCustomer(db, elsewhere, { businessName: "Fern Florist", contactName: "Lee Park", email: "lee@fern.test", idempotencyKey: crypto.randomUUID() });
  if (!r.ok) throw new Error(r.error.code);
  const [row] = await db.select().from(customers).where(eq(customers.id, r.value.customerId));
  expect(row!.organizationId).toBe(newOrgId);
  expect((await listCustomers(db, elsewhere)).map((c) => c.businessName)).toEqual(["Fern Florist"]);
});

test("Stripe events are stamped with their policy's organization and only listed there", async () => {
  const { db, broker, elsewhere, policyId } = await twoOrganizations();
  await handleStripeEvent(db, { id: "evt_scoped", type: "checkout.session.expired", data: { object: { id: "cs_x", metadata: { policyId } } } }, { asOf: "2026-11-01" });
  const [row] = await db.select().from(integrationEvents).where(eq(integrationEvents.eventId, "evt_scoped"));
  expect(row!.organizationId).toBe(DEMO_ORGANIZATION.id);
  expect((await listIntegrationEvents(db, broker, {})).map((e) => e.eventId)).toContain("evt_scoped");
  expect(await listIntegrationEvents(db, elsewhere, {})).toEqual([]);
});

test("switching needs membership, and a session in an organization the broker left is no longer valid", async () => {
  const { db, broker, elsewhere, newOrgId } = await twoOrganizations();
  expect(await switchOrganization(db, broker, newOrgId)).toEqual({ ok: true, value: elsewhere });
  expect(await switchOrganization(db, broker, crypto.randomUUID())).toMatchObject({ ok: false, error: { code: "not_a_member" } });
  expect(await switchOrganization(db, broker, "not-a-uuid")).toMatchObject({ ok: false, error: { code: "not_a_member" } });

  expect(await sessionStillValid(db, elsewhere)).toBe(true);
  await db.delete(organizationMembers).where(eq(organizationMembers.organizationId, newOrgId));
  expect(await sessionStillValid(db, elsewhere)).toBe(false);
  expect(await sessionStillValid(db, { ...broker, organizationId: null })).toBe(false);
});

test("Reset demo rebuilds the demo organization and leaves other organizations' customers alone", async () => {
  const { db, broker } = await createTestDb();
  await seedDemo(db, broker);
  const created = await createOrganization(db, broker, { name: "Northwind Brokers", idempotencyKey: crypto.randomUUID() });
  if (!created.ok) throw new Error(created.error.code);
  const elsewhere: SessionUser = { ...broker, organizationId: created.value.id };
  await createCustomer(db, elsewhere, { businessName: "Fern Florist", contactName: "Lee Park", email: "lee@fern.test", idempotencyKey: crypto.randomUUID() });

  // Reset works from any organization the broker is in, but only rebuilds the demo one.
  expect(await resetDemo(db, elsewhere)).toEqual({ ok: true, value: { seeded: true } });
  expect((await listCustomers(db, elsewhere)).map((c) => c.businessName)).toEqual(["Fern Florist"]);
  expect(await listCustomers(db, broker)).toHaveLength(3);
});

test("only members of the demo organization can reset it", async () => {
  const { db, broker } = await createTestDb();
  await db.delete(organizationMembers).where(eq(organizationMembers.userId, broker.userId));
  expect(await resetDemo(db, broker)).toMatchObject({ ok: false, error: { code: "forbidden" } });
});
