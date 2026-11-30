import { expect, test } from "vitest";
import type { CustomerPortal } from "@/server/services/portal";
import { exitHrefFor, findPolicy, pickPolicy, singlePolicyRedirect } from "./pick-policy";

const view = (id: string) => ({ snapshot: { id } }) as CustomerPortal["policies"][number];
const portal = (ids: string[]): CustomerPortal => ({ customer: { id: "c1", businessName: "B", contactName: "C", email: "e" }, policies: ids.map(view) });

test("pickPolicy honours ?policy= only for this customer's policies", () => {
  expect(pickPolicy(portal(["new", "old"]), "old")!.snapshot.id).toBe("old");
  expect(pickPolicy(portal(["new", "old"]), "someone-elses")!.snapshot.id).toBe("new");
  expect(pickPolicy(portal([]), undefined)).toBeNull();
});

test("Exit returns the broker to the policy, or the customers list when there is none", () => {
  expect(exitHrefFor(portal(["new", "old"]), "old")).toBe("/broker/policies/old");
  expect(exitHrefFor(portal(["new"]), undefined)).toBe("/broker/policies/new");
  expect(exitHrefFor(portal([]), undefined)).toBe("/broker/customers");
});

test("Billing goes straight to the policy when there is exactly one, keeping the Stripe return status", () => {
  expect(singlePolicyRedirect(portal(["only"]), "/portal/billing")).toBe("/portal/billing/only");
  expect(singlePolicyRedirect(portal(["only"]), "/portal/billing", "success")).toBe("/portal/billing/only?checkout=success");
  expect(singlePolicyRedirect(portal(["a", "b"]), "/portal/billing")).toBeNull();
  expect(singlePolicyRedirect(portal([]), "/portal/billing")).toBeNull();
});

test("findPolicy only finds this customer's policies", () => {
  expect(findPolicy(portal(["a", "b"]), "b")!.snapshot.id).toBe("b");
  expect(findPolicy(portal(["a"]), "someone-elses")).toBeNull();
});
