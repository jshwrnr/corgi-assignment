import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { users } from "@/db/schema";
import { verifyPassword } from "../auth/password";
import { createTestDb } from "../test-db";
import { createCustomer, listCustomers } from "./customers";

const input = (over: Partial<Parameters<typeof createCustomer>[2]> = {}) => ({
  businessName: "Brightside Coffee Co.",
  contactName: "Ava Chen",
  email: "Ava@Brightside.test",
  idempotencyKey: crypto.randomUUID(),
  ...over,
});

test("creates the customer and an owner login whose password works", async () => {
  const { db, broker } = await createTestDb();
  const r = await createCustomer(db, broker, input());
  if (!r.ok || !r.value.login.password) throw new Error("expected a fresh login");
  expect(r.value.login.email).toBe("ava@brightside.test");
  // Three groups of four from 31 unambiguous characters: about 59 bits, readable over the phone.
  expect(r.value.login.password).toMatch(/^[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}$/);
  const [owner] = await db.select().from(users).where(eq(users.email, "ava@brightside.test"));
  expect(owner).toMatchObject({ role: "owner", customerId: r.value.customerId, name: "Ava Chen" });
  expect(await verifyPassword(r.value.login.password, owner!.passwordHash)).toBe(true);
});

test("a taken email is refused", async () => {
  const { db, broker } = await createTestDb();
  await createCustomer(db, broker, input());
  expect(await createCustomer(db, broker, input())).toMatchObject({ ok: false, error: { code: "email_taken" } });
  expect(await createCustomer(db, broker, input({ email: "broker@test.test" }))).toMatchObject({ ok: false, error: { code: "email_taken" } });
});

test("owners can't create customers", async () => {
  const { db, broker } = await createTestDb();
  const owner = { ...broker, role: "owner" as const, customerId: "x" };
  expect(await createCustomer(db, owner, input())).toMatchObject({ ok: false, error: { code: "forbidden" } });
});

test("invalid input is refused with a message", async () => {
  const { db, broker } = await createTestDb();
  expect(await createCustomer(db, broker, input({ email: "nope", businessName: "" }))).toMatchObject({ ok: false, error: { code: "invalid_input" } });
});

test("same idempotency key creates one customer; the password is never stored for replay", async () => {
  const { db, broker } = await createTestDb();
  const i = input();
  const a = await createCustomer(db, broker, i);
  const b = await createCustomer(db, broker, i);
  if (!a.ok || !b.ok) throw new Error("expected ok");
  expect(b.value.customerId).toBe(a.value.customerId);
  expect(b.value.login).toEqual({ email: "ava@brightside.test", password: null });
  expect(await listCustomers(db, broker)).toHaveLength(1);
});

test("listCustomers is broker-only", async () => {
  const { db, broker } = await createTestDb();
  await createCustomer(db, broker, input());
  const rows = await listCustomers(db, broker);
  expect(rows[0]).toMatchObject({ businessName: "Brightside Coffee Co.", policyCount: 0 });
  expect(await listCustomers(db, { ...broker, role: "owner", customerId: rows[0]!.id })).toEqual([]);
});
