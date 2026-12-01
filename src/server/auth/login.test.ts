import { expect, test } from "vitest";
import { users } from "@/db/schema";
import { createTestDb } from "../test-db";
import { authenticate, MAX_FAILURES_PER_EMAIL_AND_IP } from "./login";
import { hashPassword } from "./password";

async function withUser() {
  const { db } = await createTestDb();
  await db.insert(users).values({ email: "owner@shop.test", name: "Sam", role: "owner", passwordHash: await hashPassword("right-password") });
  return db;
}
const now = new Date("2026-12-01T10:00:00Z");

test("the right password signs in; a wrong password or unknown email gets the same answer", async () => {
  const db = await withUser();
  expect(await authenticate(db, { email: "owner@shop.test", password: "right-password", ip: "1.1.1.1" }, now)).toMatchObject({ ok: true, value: { email: "owner@shop.test" } });
  const wrong = await authenticate(db, { email: "owner@shop.test", password: "nope", ip: "1.1.1.1" }, now);
  const unknown = await authenticate(db, { email: "nobody@shop.test", password: "nope", ip: "1.1.1.1" }, now);
  expect(wrong).toEqual(unknown);
  expect(wrong).toMatchObject({ ok: false, error: { code: "invalid_credentials" } });
});

test("after too many failures from one address, even the right password is refused for 15 minutes", async () => {
  const db = await withUser();
  for (let i = 0; i < MAX_FAILURES_PER_EMAIL_AND_IP; i++) await authenticate(db, { email: "owner@shop.test", password: `guess-${i}`, ip: "6.6.6.6" }, now);
  expect(await authenticate(db, { email: "owner@shop.test", password: "right-password", ip: "6.6.6.6" }, now)).toMatchObject({ ok: false, error: { code: "too_many_attempts" } });
  // The demo logins are public: one address guessing can't lock everyone else out.
  expect(await authenticate(db, { email: "owner@shop.test", password: "right-password", ip: "2.2.2.2" }, now)).toMatchObject({ ok: true });
  // Fifteen minutes later the address can try again.
  const later = new Date(now.getTime() + 15 * 60_000 + 1);
  expect(await authenticate(db, { email: "owner@shop.test", password: "right-password", ip: "6.6.6.6" }, later)).toMatchObject({ ok: true });
});
