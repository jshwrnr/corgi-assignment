"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifier } from "../email";
import { db } from "@/db";
import { requireUser } from "../auth/current-user";
import { cancelPolicy } from "../services/cancellation";
import { closeOpenCheckouts } from "../services/checkout";
import { refundCredit } from "../services/refunds";
import { withSeedSupport } from "../stripe/seed-gateway";
import { stripeGateway } from "../stripe/stripe-gateway";
import { getAsOfDateFor } from "../settings";

export async function cancelPolicyAction(input: Parameters<typeof cancelPolicy>[2]) {
  const user = await requireUser("broker");
  const { date } = await getAsOfDateFor(user);
  const result = await cancelPolicy(db, user, input, { asOf: date });
  const gateway = withSeedSupport(stripeGateway);
  // A payment page opened before the cancellation would charge the old amount: close it. (If it was paid anyway,
  // the webhook books the payment and refunds what the cancelled policy no longer needs.)
  if (result.ok) await closeOpenCheckouts(db, gateway, input.policyId, "the policy was cancelled").catch((e) => console.error("Couldn't close checkout pages after cancelling", e));
  // Send the refund the cancellation recorded (spec §5.8). If this never runs, the broker sees "Retry refund".
  let refund: Awaited<ReturnType<typeof refundCredit>> | null = null;
  if (result.ok && result.value.refundDueCents > 0) {
    refund = await refundCredit(db, gateway, user, { policyId: input.policyId, expectedCreditCents: result.value.refundDueCents, idempotencyKey: crypto.randomUUID() }, { asOf: date });
  }
  if (result.ok) {
    const preview = result.value;
    const sentRefunds = refund?.ok ? refund.value.parts.filter((p) => p.status === "succeeded").map((p) => p.refundPaymentId) : [];
    after(async () => {
      const n = notifier();
      await n?.policyCancelled(input.policyId, input.cancelOn, preview);
      for (const id of sentRefunds) await n?.refundSent(input.policyId, id);
    });
    revalidatePath(`/broker/policies/${input.policyId}`);
    revalidatePath("/broker/policies");
  }
  return result.ok ? { ...result, refund } : result;
}
