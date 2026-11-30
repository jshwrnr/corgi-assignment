import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { settings } from "@/db/schema";
import { createTestDb } from "../test-db";
import { addCustomer, ownerOf } from "./fixtures";
import { issuePolicy } from "./policies";
import { setAsOfDate } from "./settings";

test("sets and resets the demo clock", async () => {
  const { db, broker } = await createTestDb();
  expect(await setAsOfDate(db, broker, { asOfOn: "2026-11-22" }, { today: "2026-11-30" })).toEqual({ ok: true, value: { asOfOn: "2026-11-22" } });
  expect((await db.select().from(settings).where(eq(settings.id, 1)))[0]!.asOfOn).toBe("2026-11-22");
  expect(await setAsOfDate(db, broker, { asOfOn: null }, { today: "2026-11-30" })).toEqual({ ok: true, value: { asOfOn: null } });
});

test("refuses to move the clock before existing ledger entries (including on reset)", async () => {
  const { db, broker } = await createTestDb();
  const customerId = await addCustomer(db, broker);
  await issuePolicy(db, broker, { customerId, startOn: "2026-10-01", endOn: "2027-10-01", addOns: [], idempotencyKey: crypto.randomUUID() }, { asOf: "2026-12-21" });
  const r = await setAsOfDate(db, broker, { asOfOn: "2026-12-01" }, { today: "2026-11-30" });
  expect(r).toMatchObject({ ok: false, error: { code: "clock_before_ledger" } });
  if (!r.ok) expect(r.error.message).toContain("Dec 21, 2026");
  expect(await setAsOfDate(db, broker, { asOfOn: null }, { today: "2026-11-30" })).toMatchObject({ ok: false, error: { code: "clock_before_ledger" } });
  expect((await setAsOfDate(db, broker, { asOfOn: "2026-12-21" }, { today: "2026-11-30" })).ok).toBe(true);
});

test("broker only, valid dates only", async () => {
  const { db, broker } = await createTestDb();
  expect(await setAsOfDate(db, ownerOf(broker, crypto.randomUUID()), { asOfOn: "2026-11-22" }, { today: "2026-11-30" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
  expect(await setAsOfDate(db, broker, { asOfOn: "2026-13-01" }, { today: "2026-11-30" })).toMatchObject({ ok: false, error: { code: "invalid_input" } });
});
