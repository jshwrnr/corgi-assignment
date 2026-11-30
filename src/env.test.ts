import { expect, test } from "vitest";
import { parseEnv } from "./env";

test("accepts the required keys", () => {
  const env = parseEnv({ DATABASE_URL: "postgres://x", SESSION_SECRET: "a".repeat(32) });
  expect(env.DATABASE_URL).toBe("postgres://x");
  expect(env.STRIPE_SECRET_KEY).toBeUndefined();
});

test("names the missing key", () => {
  expect(() => parseEnv({ DATABASE_URL: "postgres://x" })).toThrow(/SESSION_SECRET/);
});

test("rejects a short session secret", () => {
  expect(() => parseEnv({ DATABASE_URL: "postgres://x", SESSION_SECRET: "short" })).toThrow(/SESSION_SECRET/);
});
