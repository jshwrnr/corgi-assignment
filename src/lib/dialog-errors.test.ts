import { expect, test } from "vitest";
import { needsFreshData, tryFormatDate } from "./dialog-errors";

test("errors that mean the page is out of date trigger a refresh", () => {
  for (const code of ["stale_preview", "policy_cancelled", "line_voided", "already_voided", "coverage_already_active", "policy_not_found"]) {
    expect(needsFreshData(code)).toBe(true);
  }
  expect(needsFreshData("invalid_input")).toBe(false);
  expect(needsFreshData("outside_term")).toBe(false);
});

test("tryFormatDate never throws on half-typed dates", () => {
  expect(tryFormatDate("2026-10-25")).toBe("Oct 25, 2026");
  expect(tryFormatDate("20261-10-25")).toBe("—");
  expect(tryFormatDate("", "Nov 1, 2026")).toBe("Nov 1, 2026");
});
