import { expect, test } from "vitest";
import { formatUSD, prorate } from "./money";

test("prorate: debrief values", () => {
  expect(prorate(120000, 334, 365)).toBe(109808);
  expect(prorate(120000, 341, 365)).toBe(112110);
  expect(prorate(120000, 327, 365)).toBe(107507);
});

test("prorate: half-up", () => {
  expect(prorate(1, 1, 2)).toBe(1);
  expect(prorate(3, 1, 2)).toBe(2);
  expect(prorate(180000, 1, 365)).toBe(493);
});

test("prorate: full term equals annual, incl. leap year", () => {
  expect(prorate(180000, 365, 365)).toBe(180000);
  expect(prorate(180000, 366, 366)).toBe(180000);
});

test("prorate: large values stay exact", () => {
  expect(prorate(99_999_999, 366, 366)).toBe(99_999_999);
});

test("prorate: zero days", () => {
  expect(prorate(120000, 0, 365)).toBe(0);
});

test("prorate rejects non-integer or negative inputs", () => {
  expect(() => prorate(1.5, 1, 365)).toThrow();
  expect(() => prorate(100, -1, 365)).toThrow();
  expect(() => prorate(100, 1, 0)).toThrow();
});

test("formatUSD", () => {
  expect(formatUSD(109808)).toBe("$1,098.08");
  expect(formatUSD(-2301)).toBe("-$23.01");
  expect(formatUSD(120000, { trimZeroCents: true })).toBe("$1,200");
  expect(formatUSD(0)).toBe("$0.00");
});
