import { expect, test } from "vitest";
import { formatMoment } from "./date-time";

test("moments are shown in US Eastern time whatever the runtime's zone", () => {
  expect(formatMoment("2026-10-01T15:00:00.000Z")).toBe("Oct 1, 2026, 11:00 AM EDT");
  expect(formatMoment("2026-12-01T15:00:00.000Z")).toBe("Dec 1, 2026, 10:00 AM EST");
  expect(formatMoment("2026-12-01T15:00:05.000Z", "withSeconds")).toBe("Dec 1, 10:00:05 AM EST");
});
