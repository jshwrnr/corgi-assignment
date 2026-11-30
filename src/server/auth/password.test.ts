import { expect, test } from "vitest";
import { hashPassword, verifyPassword } from "./password";

test("hash and verify", async () => {
  const hash = await hashPassword("demo-owner-2026");
  expect(hash).not.toContain("demo-owner-2026");
  expect(await verifyPassword("demo-owner-2026", hash)).toBe(true);
  expect(await verifyPassword("wrong", hash)).toBe(false);
});
