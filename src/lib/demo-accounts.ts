/** Public demo credentials (test values only). Shown on the login page and in the README. */
export const DEMO_ACCOUNTS = [
  { role: "broker", label: "Broker", name: "Dana Levi", email: "broker@policyline.test", password: "demo-broker-2026" },
  { role: "owner", label: "Policyholder", name: "Sam Ortiz", email: "owner@mapleandrye.test", password: "demo-owner-2026" },
] as const;

export const DEMO_CUSTOMER = {
  businessName: "Maple & Rye Bakery LLC",
  contactName: "Sam Ortiz",
  email: "owner@mapleandrye.test",
} as const;

/**
 * The brokerage the demo businesses belong to. Created by migration 0006 (which moved the data that existed
 * before organizations into it); "Reset demo" rebuilds its businesses and leaves every other organization alone.
 */
export const DEMO_ORGANIZATION = { id: "2007303d-30b3-4561-9a57-39ffd252dff9", name: "Harbor Lane Insurance" } as const;

/** Seeded businesses (fictional). All owners use the demo owner password. */
export const DEMO_CUSTOMERS = [
  { key: "maple", businessName: "Maple & Rye Bakery LLC", contactName: "Sam Ortiz", email: "owner@mapleandrye.test" },
  { key: "brightside", businessName: "Brightside Coffee Co.", contactName: "Ava Chen", email: "owner@brightside.test" },
  { key: "harbor", businessName: "Harbor Point Studio", contactName: "Noa Brennan", email: "owner@harborpoint.test" },
] as const;

/** The demo clock after seeding: "three weeks later" than the Cyber endorsement. */
export const DEMO_AS_OF = "2026-11-22";
