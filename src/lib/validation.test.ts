import { expect, test } from "vitest";
import { calendarDate, reason } from "./validation";

test("calendarDate accepts real dates only", () => {
  expect(calendarDate.safeParse("2026-11-01").success).toBe(true);
  expect(calendarDate.safeParse("2026-02-30").success).toBe(false);
  expect(calendarDate.safeParse("11/01/2026").success).toBe(false);
});

test("reason needs a few words", () => {
  expect(reason.safeParse("ok").success).toBe(false);
  expect(reason.safeParse("  Broker entered the wrong date  ").data).toBe("Broker entered the wrong date");
});

test("reason is capped (it's stored, shown and emailed)", () => {
  expect(reason.safeParse("x".repeat(500)).success).toBe(true);
  expect(reason.safeParse("x".repeat(501)).success).toBe(false);
});
