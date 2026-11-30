"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { requireUser } from "../auth/current-user";
import { cancelPolicy } from "../services/cancellation";
import { refundCredit } from "../services/refunds";
import { stripeGateway } from "../stripe/stripe-gateway";
import { getAsOfDate } from "../settings";

export async function cancelPolicyAction(input: Parameters<typeof cancelPolicy>[2]) {
  const user = await requireUser("broker");
  const { date } = await getAsOfDate();
  const result = await cancelPolicy(db, user, input, { asOf: date });
  // Spec §5.8: whatever was paid beyond the earned premium goes back through Stripe straight away.
  let refund: Awaited<ReturnType<typeof refundCredit>> | null = null;
  if (result.ok && result.value.refundDueCents > 0) {
    refund = await refundCredit(db, stripeGateway, user, { policyId: input.policyId, expectedCreditCents: result.value.refundDueCents, idempotencyKey: crypto.randomUUID() }, { asOf: date });
  }
  if (result.ok) {
    revalidatePath(`/broker/policies/${input.policyId}`);
    revalidatePath("/broker/policies");
  }
  return result.ok ? { ...result, refund } : result;
}
