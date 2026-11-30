import { expect, test } from "vitest";
import {
  addDays,
  addYears,
  compareDates,
  daysBetween,
  formatDate,
  isWithin,
  maxDate,
  parseCalendarDate,
  yearDaysFrom,
} from "./dates";

test("daysBetween", () => {
  expect(daysBetween("2026-11-01", "2027-10-01")).toBe(334);
  expect(daysBetween("2026-10-25", "2027-10-01")).toBe(341);
  expect(daysBetween("2027-04-01", "2027-10-01")).toBe(183);
  expect(daysBetween("2026-10-01", "2026-10-02")).toBe(1);
  expect(daysBetween("2026-10-02", "2026-10-01")).toBe(-1);
});

test("yearDaysFrom handles leap years", () => {
  expect(yearDaysFrom("2026-10-01")).toBe(365);
  expect(yearDaysFrom("2027-10-01")).toBe(366);
  expect(addYears("2028-02-29", 1)).toBe("2029-02-28");
});

test("isWithin is end-exclusive", () => {
  expect(isWithin("2026-10-01", "2026-10-01", "2027-10-01")).toBe(true);
  expect(isWithin("2027-10-01", "2026-10-01", "2027-10-01")).toBe(false);
  expect(isWithin("2026-09-30", "2026-10-01", "2027-10-01")).toBe(false);
});

test("addDays / formatDate / parse", () => {
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(formatDate("2026-11-01")).toBe("Nov 1, 2026");
  expect(parseCalendarDate("2026-11-01")).toBe("2026-11-01");
  expect(() => parseCalendarDate("2026-02-30")).toThrow();
  expect(() => parseCalendarDate("11/01/2026")).toThrow();
});

test("compareDates / maxDate", () => {
  expect(compareDates("2026-10-01", "2026-10-02")).toBe(-1);
  expect(compareDates("2026-10-02", "2026-10-02")).toBe(0);
  expect(maxDate("2027-04-01", "2026-10-25")).toBe("2027-04-01");
});
