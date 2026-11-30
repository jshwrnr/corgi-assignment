"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { requireUser } from "../auth/current-user";
import { refundCredit } from "../services/refunds";
import { getAsOfDate } from "../settings";
import { stripeGateway } from "../stripe/stripe-gateway";

export async function refundCreditAction(input: Parameters<typeof refundCredit>[3]) {
  const user = await requireUser("broker");
  const { date } = await getAsOfDate();
  const result = await refundCredit(db, stripeGateway, user, input, { asOf: date });
  revalidatePath(`/broker/policies/${input.policyId}`);
  return result;
}
