// Test-only builders. Not imported by production code.
import { computeLineCharge } from "./charge";
import { COVERAGES } from "./catalog";
import type { CalendarDate } from "./dates";
import type { Cents } from "./money";
import type { CoverageCode, LedgerEntry, LedgerEntryDraft, PolicySnapshot } from "./types";

let clock = 0;
const nextCreatedAt = () => new Date(Date.UTC(2026, 0, 1) + ++clock * 1000).toISOString();
let idCounter = 0;
let seqCounter = 0;
const nextSeq = () => ++seqCounter;

const POLICY_START = "2026-10-01";
const POLICY_END = "2027-10-01";

function chargeEntry(id: string, lineId: string, code: CoverageCode, type: "premium_charge" | "endorsement_charge", effectiveOn: CalendarDate): LedgerEntry {
  const c = computeLineCharge({
    coverageCode: code, annualPremiumCents: COVERAGES[code].annualPremiumCents,
    effectiveOn, policyStartOn: POLICY_START, policyEndOn: POLICY_END,
  });
  return {
    id, type, amountCents: c.amountCents, coverageLineId: lineId, reversesEntryId: null,
    paymentId: null, policyEventId: null, postedOn: effectiveOn, coverageEffectiveOn: effectiveOn, createdAt: nextCreatedAt(), seq: nextSeq(),
    explanation: { label: `${COVERAGES[code].name} — ${type === "premium_charge" ? "premium" : "endorsement"}`, ...c.explanation },
  };
}

function paymentEntry(id: string, amountCents: Cents, paymentId: string, effectiveOn: CalendarDate): LedgerEntry {
  return {
    id, type: "payment", amountCents: -amountCents, coverageLineId: null, reversesEntryId: null,
    paymentId, policyEventId: null, postedOn: effectiveOn, coverageEffectiveOn: null, createdAt: nextCreatedAt(), seq: nextSeq(),
    explanation: { label: "Payment", text: `Payment received`, formula: "payment", inputs: { amountCents } },
  };
}

/** Debrief policy: GL issued 2026-10-01, Cyber endorsed effective 2026-11-01; both paid by default. */
export function debriefPolicy(opts: { paid?: boolean } = {}): PolicySnapshot {
  const paid = opts.paid ?? true;
  const entries: LedgerEntry[] = [chargeEntry("e_gl", "ln_gl", "gl", "premium_charge", "2026-10-01")];
  if (paid) entries.push(paymentEntry("e_pay1", 180000, "pay_1", "2026-10-01"));
  entries.push(chargeEntry("e_cy", "ln_cy", "cyber", "endorsement_charge", "2026-11-01"));
  if (paid) entries.push(paymentEntry("e_pay2", 109808, "pay_2", "2026-11-01"));
  return {
    id: "pol_1", startOn: POLICY_START, endOn: POLICY_END, status: "active", cancelledOn: null,
    lines: [
      { id: "ln_gl", coverageCode: "gl", annualPremiumCents: 180000, effectiveOn: "2026-10-01", status: "active", source: "issuance" },
      { id: "ln_cy", coverageCode: "cyber", annualPremiumCents: 120000, effectiveOn: "2026-11-01", status: "active", source: "endorsement" },
    ],
    entries,
  };
}

export function applyDrafts(policy: PolicySnapshot, drafts: LedgerEntryDraft[], postedOn: CalendarDate, opts: { policyEventId?: string } = {}): PolicySnapshot {
  const added: LedgerEntry[] = drafts.map((d) => ({
    ...d, id: `d_${++idCounter}`, paymentId: null, policyEventId: opts.policyEventId ?? null,
    postedOn, createdAt: nextCreatedAt(), seq: nextSeq(),
  }));
  return { ...policy, entries: [...policy.entries, ...added] };
}

export function addPayment(policy: PolicySnapshot, amountCents: Cents, paymentId: string, effectiveOn: CalendarDate): PolicySnapshot {
  return { ...policy, entries: [...policy.entries, paymentEntry(`e_${paymentId}`, amountCents, paymentId, effectiveOn)] };
}

export function voidLine(policy: PolicySnapshot, lineId: string): PolicySnapshot {
  return { ...policy, lines: policy.lines.map((l) => (l.id === lineId ? { ...l, status: "voided" as const } : l)) };
}
