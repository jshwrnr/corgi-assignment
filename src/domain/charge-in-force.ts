import type { CalendarDate } from "./dates";
import { CHARGE_TYPES, type LedgerEntry, type PolicySnapshot } from "./types";

/** The latest charge for a coverage line that no other entry reverses. */
export function chargeInForce(policy: PolicySnapshot, coverageLineId: string): LedgerEntry | null {
  const reversed = new Set(policy.entries.map((e) => e.reversesEntryId).filter((id): id is string => id !== null));
  const charges = policy.entries.filter(
    (e) => e.coverageLineId === coverageLineId && CHARGE_TYPES.includes(e.type) && !reversed.has(e.id),
  );
  return charges.at(-1) ?? null;
}

/** A line's current effective date: the one its charge in force was computed from. */
export function currentEffectiveOn(policy: PolicySnapshot, coverageLineId: string): CalendarDate | null {
  const charge = chargeInForce(policy, coverageLineId);
  const fromCharge = charge?.explanation.inputs.effectiveOn;
  if (typeof fromCharge === "string") return fromCharge;
  return policy.lines.find((l) => l.id === coverageLineId)?.effectiveOn ?? null;
}
