import { computeBalance } from "./balance";
import { COVERAGES } from "./catalog";
import { chargeInForce } from "./charge-in-force";
import type { Cents } from "./money";
import { err, ok, type Result } from "./result";
import { reversalOf } from "./reversal";
import type { LedgerEntryDraft, PolicySnapshot } from "./types";

/** Spec §5.6B: remove an endorsement added by mistake by reversing its charge in force. */
export function planVoid(
  policy: PolicySnapshot,
  input: { coverageLineId: string },
): Result<{ entries: [LedgerEntryDraft]; preview: { reversedChargeCents: Cents; balanceBeforeCents: Cents; balanceAfterCents: Cents } }> {
  if (policy.status === "cancelled") return err("policy_cancelled", "This policy is cancelled, so it can't be changed.");
  const line = policy.lines.find((l) => l.id === input.coverageLineId);
  if (!line) return err("line_not_found", "That coverage isn't on this policy.");
  if (COVERAGES[line.coverageCode].kind === "base") return err("cannot_void_base", "General Liability can't be removed. Cancel the policy instead.");
  if (line.status === "voided") return err("already_voided", "This coverage was already removed.");
  const current = chargeInForce(policy, line.id);
  if (!current) return err("line_not_found", "That coverage has no charge to remove.");
  const before = computeBalance(policy.entries).balanceCents;
  return ok({
    entries: [reversalOf(current, "void_reversal", line.coverageCode)],
    preview: { reversedChargeCents: current.amountCents, balanceBeforeCents: before, balanceAfterCents: before - current.amountCents },
  });
}
