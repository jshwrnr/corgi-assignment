import { expect, test } from "vitest";
import { homeFor } from "./home";

test("homeFor sends each role to its own area", () => {
  expect(homeFor({ role: "broker" })).toBe("/broker/policies");
  expect(homeFor({ role: "owner" })).toBe("/portal/coverage");
});
