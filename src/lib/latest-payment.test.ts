import { expect, test } from "vitest";
import { latestPayment } from "./latest-payment";

const p = (status: string, createdAt: string, direction: "in" | "out" = "in") => ({ status, createdAt, direction });

test("the newest incoming payment decides what the customer is told after Stripe", () => {
  expect(latestPayment([])).toBe("none");
  expect(latestPayment([p("succeeded", "2026-11-01T00:00:00Z"), p("failed", "2026-11-02T00:00:00Z")])).toBe("failed");
  expect(latestPayment([p("failed", "2026-11-01T00:00:00Z"), p("processing", "2026-11-02T00:00:00Z")])).toBe("waiting");
  // A pending refund isn't a payment being confirmed.
  expect(latestPayment([p("succeeded", "2026-11-01T00:00:00Z"), p("pending", "2026-11-03T00:00:00Z", "out")])).toBe("paid");
});
