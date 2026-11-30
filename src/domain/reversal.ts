import { COVERAGES } from "./catalog";
import { formatDate } from "./dates";
import { formatUSD } from "./money";
import type { CoverageCode, LedgerEntry, LedgerEntryDraft, LedgerEntryType } from "./types";

/** A draft that exactly negates `charge`, linked to it. */
export function reversalOf(
  charge: LedgerEntry,
  type: Extract<LedgerEntryType, "correction_reversal" | "void_reversal">,
  coverageCode: CoverageCode,
): LedgerEntryDraft {
  const name = COVERAGES[coverageCode].name;
  const effectiveOn = charge.explanation.inputs.effectiveOn;
  if (typeof effectiveOn !== "string") throw new Error(`Charge ${charge.id} has no effective date in its explanation`);
  return {
    type,
    amountCents: -charge.amountCents,
    coverageLineId: charge.coverageLineId,
    reversesEntryId: charge.id,
    explanation: {
      label: `${name} — ${type === "void_reversal" ? "removed" : "reversed"}`,
      text: `Reverses ${name} charge of ${formatUSD(charge.amountCents)} (effective ${formatDate(effectiveOn)})`,
      formula: "−(original charge)",
      inputs: { reversedEntryId: charge.id, reversedAmountCents: charge.amountCents, effectiveOn },
    },
  };
}
