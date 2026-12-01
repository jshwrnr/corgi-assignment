"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifier } from "../email";
import { db } from "@/db";
import { requireUser } from "../auth/current-user";
import { refundCredit } from "../services/refunds";
import { getAsOfDateFor } from "../settings";
import { withSeedSupport } from "../stripe/seed-gateway";
import { stripeGateway } from "../stripe/stripe-gateway";

export async function refundCreditAction(input: Parameters<typeof refundCredit>[3]) {
  const user = await requireUser("broker");
  const { date } = await getAsOfDateFor(user);
  const result = await refundCredit(db, withSeedSupport(stripeGateway), user, input, { asOf: date });
  if (result.ok) {
    const sent = result.value.parts.filter((p) => p.status === "succeeded").map((p) => p.refundPaymentId);
    after(async () => {
      for (const id of sent) await notifier()?.refundSent(input.policyId, id);
    });
  }
  revalidatePath(`/broker/policies/${input.policyId}`);
  return result;
}
