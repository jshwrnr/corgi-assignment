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

test("a production deployment must have Stripe, its webhook secret and Resend, or it refuses to start", () => {
  const base = { DATABASE_URL: "postgres://x", SESSION_SECRET: "a".repeat(32), VERCEL_ENV: "production" };
  expect(() => parseEnv(base)).toThrow(/STRIPE_SECRET_KEY.*STRIPE_WEBHOOK_SECRET.*RESEND_API_KEY.*EMAIL_TO_OVERRIDE/);
  const full = { ...base, STRIPE_SECRET_KEY: "sk_test_x", STRIPE_WEBHOOK_SECRET: "whsec_x", RESEND_API_KEY: "re_x", EMAIL_TO_OVERRIDE: "inbox@example.com" };
  expect(parseEnv(full).STRIPE_WEBHOOK_SECRET).toBe("whsec_x");
  // Previews and local runs can go without them.
  expect(() => parseEnv({ ...base, VERCEL_ENV: "preview" })).not.toThrow();
});
