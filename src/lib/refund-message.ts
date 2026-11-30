import { formatUSD } from "@/domain/money";
import type { Result } from "@/domain/result";

type RefundResult = Result<{ refundedCents: number; parts: { status: "pending" | "succeeded" | "failed"; amountCents: number }[] }>;

/** What to tell the broker after a refund attempt — never claim money moved when it didn't. */
export function refundToast(r: RefundResult): { kind: "success" | "warning"; text: string } {
  const retry = 'Use "Refund credit" on the policy';
  if (!r.ok) return { kind: "warning", text: `The refund wasn't sent: ${r.error.message} ${retry}.` };
  const { parts, refundedCents } = r.value;
  const failed = parts.filter((p) => p.status === "failed");
  if (failed.length === parts.length) return { kind: "warning", text: `The refund didn't go through. ${retry} to try again.` };
  if (failed.length > 0) return { kind: "warning", text: `Only ${formatUSD(refundedCents)} of the refund went through. ${retry} to send the rest.` };
  if (parts.some((p) => p.status === "pending")) return { kind: "success", text: `Refund of ${formatUSD(refundedCents)} sent to Stripe. It'll show as refunded once Stripe confirms.` };
  return { kind: "success", text: `Refund of ${formatUSD(refundedCents)} sent through Stripe.` };
}
