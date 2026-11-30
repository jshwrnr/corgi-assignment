import { expect, test } from "vitest";
import { type SessionUser, signSession, verifySession } from "./session";

const secret = "s".repeat(48);
const user: SessionUser = { userId: "u1", role: "owner", customerId: "c1", organizationId: null, name: "Sam Ortiz", email: "owner@mapleandrye.test" };

test("round-trips a session", async () => {
  const token = await signSession(user, secret);
  expect(await verifySession(token, secret)).toEqual(user);
});

test("rejects a tampered token", async () => {
  const token = await signSession(user, secret);
  const [h, p, s] = token.split(".");
  const forged = Buffer.from(JSON.stringify({ ...user, role: "broker" })).toString("base64url");
  expect(await verifySession(`${h}.${forged}.${s}`, secret)).toBeNull();
  expect(await verifySession(`${h}.${p}.${s}x`, secret)).toBeNull();
});

test("rejects the wrong secret and garbage", async () => {
  const token = await signSession(user, secret);
  expect(await verifySession(token, "x".repeat(48))).toBeNull();
  expect(await verifySession("not-a-token", secret)).toBeNull();
});
