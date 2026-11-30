import { expect, test } from "vitest";
import type { CustomerPortal } from "@/server/services/portal";
import { endorsementNetCents, endorsementRows } from "./endorsement-rows";

test("an endorsement's balance effect: charge when added, net when corrected, reversal when removed", () => {
  expect(endorsementNetCents({ type: "endorsement_added", before: null, after: { chargeCents: 109808 } })).toBe(109808);
  expect(endorsementNetCents({ type: "endorsement_corrected", before: { chargeCents: 109808 }, after: { chargeCents: 112110, netCents: 2302 } })).toBe(2302);
  expect(endorsementNetCents({ type: "endorsement_corrected", before: {}, after: { netCents: -2301 } })).toBe(-2301);
  expect(endorsementNetCents({ type: "endorsement_voided", before: { chargeCents: 109808 }, after: null })).toBe(-109808);
});

test("rows span every policy, skip non-endorsement events, newest first", () => {
  const ev = (id: string, type: string, createdAt: string) => ({ id, type, createdAt, effectiveOn: "2026-11-01", reason: null, before: {}, after: { chargeCents: 100, netCents: 5 }, actorName: null });
  const portal = {
    customer: { id: "c", businessName: "B", contactName: "C", email: "e" },
    policies: [
      { snapshot: { id: "p1" }, policyNumber: "PL-1", events: [ev("a", "policy_issued", "2026-10-01T00:00:00Z"), ev("b", "endorsement_added", "2026-11-01T00:00:00Z")] },
      { snapshot: { id: "p2" }, policyNumber: "PL-2", events: [ev("c", "endorsement_corrected", "2026-11-22T00:00:00Z")] },
    ],
  } as unknown as CustomerPortal;
  expect(endorsementRows(portal).map((r) => [r.event.id, r.policyId, r.policyNumber, r.netCents])).toEqual([
    ["c", "p2", "PL-2", 5],
    ["b", "p1", "PL-1", 100],
  ]);
});
