import { expect, test, vi } from "vitest";

vi.mock("@/db", () => ({ db: {} }));
const { todayInNewYork } = await import("./settings");

test("today is computed in New York, not UTC", () => {
  // 03:00 UTC on Dec 1 is still Nov 30 in New York.
  expect(todayInNewYork(new Date("2026-12-01T03:00:00Z"))).toBe("2026-11-30");
  expect(todayInNewYork(new Date("2026-12-01T06:00:00Z"))).toBe("2026-12-01");
});
