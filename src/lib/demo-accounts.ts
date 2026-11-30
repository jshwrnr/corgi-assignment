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

export const BROKERAGE_NAME = "Harbor Lane Insurance";
