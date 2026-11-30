import { expect, test } from "vitest";
import { createTestDb } from "../test-db";
import { loadPolicySnapshot } from "../ledger/snapshot";
import { addCustomer, ownerOf } from "./fixtures";
import { issuePolicy, listPolicies } from "./policies";

const ctx = { asOf: "2026-10-01" };
const key = () => crypto.randomUUID();

test("issues GL + cyber with catalog prices and one policy_issued event", async () => {
  const { db, broker } = await createTestDb();
  const customerId = await addCustomer(db, broker);
  const r = await issuePolicy(db, broker, { customerId, startOn: "2026-10-01", endOn: "2027-10-01", addOns: ["cyber"], idempotencyKey: key() }, ctx);
  if (!r.ok) throw new Error(r.error.code);
  expect(r.value.totalCents).toBe(300000);
  expect(r.value.policyNumber).toMatch(/^PL-2026-\d{5}$/);
  const snap = await loadPolicySnapshot(db, r.value.policyId);
  expect(snap!.entries.map((e) => [e.type, e.amountCents])).toEqual([["premium_charge", 180000], ["premium_charge", 120000]]);
  expect(new Set(snap!.entries.map((e) => e.policyEventId)).size).toBe(1);
  expect(snap!.lines.map((l) => [l.coverageCode, l.annualPremiumCents, l.source])).toEqual([["gl", 180000, "issuance"], ["cyber", 120000, "issuance"]]);
});

test("6-month term is prorated", async () => {
  const { db, broker } = await createTestDb();
  const customerId = await addCustomer(db, broker);
  const r = await issuePolicy(db, broker, { customerId, startOn: "2026-10-01", endOn: "2027-04-01", addOns: [], idempotencyKey: key() }, ctx);
  expect(r.ok && r.value.totalCents).toBe(89753);
});

test("guards", async () => {
  const { db, broker } = await createTestDb();
  const customerId = await addCustomer(db, broker);
  const base = { customerId, startOn: "2026-10-01", endOn: "2027-10-01", addOns: [] as never[], idempotencyKey: key() };
  expect(await issuePolicy(db, broker, { ...base, endOn: "2027-10-02" }, ctx)).toMatchObject({ ok: false, error: { code: "term_too_long" } });
  expect(await issuePolicy(db, broker, { ...base, customerId: crypto.randomUUID() }, ctx)).toMatchObject({ ok: false, error: { code: "customer_not_found" } });
  expect(await issuePolicy(db, broker, { ...base, startOn: "2026-02-30" }, ctx)).toMatchObject({ ok: false, error: { code: "invalid_input" } });
  expect(await issuePolicy(db, broker, { ...base, addOns: ["gl"] as never }, ctx)).toMatchObject({ ok: false, error: { code: "invalid_input" } });
  expect(await issuePolicy(db, ownerOf(broker, customerId), base, ctx)).toMatchObject({ ok: false, error: { code: "forbidden" } });
});

test("same idempotency key issues once", async () => {
  const { db, broker } = await createTestDb();
  const customerId = await addCustomer(db, broker);
  const input = { customerId, startOn: "2026-10-01", endOn: "2027-10-01", addOns: [], idempotencyKey: key() };
  const a = await issuePolicy(db, broker, input, ctx);
  const b = await issuePolicy(db, broker, input, ctx);
  expect(b).toEqual(a);
  expect(await listPolicies(db, broker)).toHaveLength(1);
});

test("listPolicies shows balances and scopes owners to their own business", async () => {
  const { db, broker } = await createTestDb();
  const mine = await addCustomer(db, broker, "Mine Co");
  const theirs = await addCustomer(db, broker, "Theirs Co");
  await issuePolicy(db, broker, { customerId: mine, startOn: "2026-10-01", endOn: "2027-10-01", addOns: [], idempotencyKey: key() }, ctx);
  await issuePolicy(db, broker, { customerId: theirs, startOn: "2026-10-01", endOn: "2027-10-01", addOns: ["hnoa"], idempotencyKey: key() }, ctx);
  const all = await listPolicies(db, broker);
  expect(all).toHaveLength(2);
  const own = await listPolicies(db, ownerOf(broker, mine));
  expect(own.map((p) => [p.businessName, p.balance.amountDueCents])).toEqual([["Mine Co", 180000]]);
});
