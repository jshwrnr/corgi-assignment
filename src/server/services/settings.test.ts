import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { organizations } from "@/db/schema";
import { DEMO_ORGANIZATION } from "@/lib/demo-accounts";
import { createTestDb } from "../test-db";
import { addCustomer, ownerOf } from "./fixtures";
import { createOrganization } from "./organizations";
import { issuePolicy } from "./policies";
import { setAsOfDate } from "./settings";

const clockOf = async (db: Awaited<ReturnType<typeof createTestDb>>["db"], organizationId: string) =>
  (await db.select({ asOfOn: organizations.asOfOn }).from(organizations).where(eq(organizations.id, organizationId)))[0]!.asOfOn;

test("sets and resets the organization's demo clock", async () => {
  const { db, broker } = await createTestDb();
  expect(await setAsOfDate(db, broker, { asOfOn: "2026-11-22" }, { today: "2026-11-30" })).toEqual({ ok: true, value: { asOfOn: "2026-11-22" } });
  expect(await clockOf(db, DEMO_ORGANIZATION.id)).toBe("2026-11-22");
  expect(await setAsOfDate(db, broker, { asOfOn: null }, { today: "2026-11-30" })).toEqual({ ok: true, value: { asOfOn: null } });
  expect(await clockOf(db, DEMO_ORGANIZATION.id)).toBeNull();
});

test("refuses to move the clock before the organization's newest ledger entry (including on reset)", async () => {
  const { db, broker } = await createTestDb();
  const customerId = await addCustomer(db, broker);
  await issuePolicy(db, broker, { customerId, startOn: "2026-10-01", endOn: "2027-10-01", addOns: [], idempotencyKey: crypto.randomUUID() }, { asOf: "2026-12-21" });
  const r = await setAsOfDate(db, broker, { asOfOn: "2026-12-01" }, { today: "2026-11-30" });
  expect(r).toMatchObject({ ok: false, error: { code: "clock_before_ledger" } });
  if (!r.ok) expect(r.error.message).toContain("Dec 21, 2026");
  expect(await setAsOfDate(db, broker, { asOfOn: null }, { today: "2026-11-30" })).toMatchObject({ ok: false, error: { code: "clock_before_ledger" } });
  expect((await setAsOfDate(db, broker, { asOfOn: "2026-12-21" }, { today: "2026-11-30" })).ok).toBe(true);
});

test("each organization has its own clock: another organization moving theirs forward doesn't hold this one back", async () => {
  const { db, broker } = await createTestDb();
  const org = await createOrganization(db, broker, { name: "Other Brokerage", idempotencyKey: crypto.randomUUID() });
  if (!org.ok) throw new Error(org.error.code);
  const other = { ...broker, organizationId: org.value.id };
  expect((await setAsOfDate(db, other, { asOfOn: "2027-06-01" }, { today: "2026-11-30" })).ok).toBe(true);
  const customerId = await addCustomer(db, other, "Elsewhere LLC");
  await issuePolicy(db, other, { customerId, startOn: "2027-06-01", endOn: "2028-06-01", addOns: [], idempotencyKey: crypto.randomUUID() }, { asOf: "2027-06-01" });

  expect(await setAsOfDate(db, broker, { asOfOn: "2026-11-22" }, { today: "2026-11-30" })).toMatchObject({ ok: true });
  expect(await clockOf(db, DEMO_ORGANIZATION.id)).toBe("2026-11-22");
  expect(await clockOf(db, org.value.id)).toBe("2027-06-01");
});

test("broker only, valid dates only", async () => {
  const { db, broker } = await createTestDb();
  expect(await setAsOfDate(db, ownerOf(broker, crypto.randomUUID()), { asOfOn: "2026-11-22" }, { today: "2026-11-30" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
  expect(await setAsOfDate(db, broker, { asOfOn: "2026-13-01" }, { today: "2026-11-30" })).toMatchObject({ ok: false, error: { code: "invalid_input" } });
});
