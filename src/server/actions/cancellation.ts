"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { requireUser } from "../auth/current-user";
import { cancelPolicy } from "../services/cancellation";
import { getAsOfDate } from "../settings";

export async function cancelPolicyAction(input: Parameters<typeof cancelPolicy>[2]) {
  const user = await requireUser("broker");
  const { date } = await getAsOfDate();
  const result = await cancelPolicy(db, user, input, { asOf: date });
  if (result.ok) {
    revalidatePath(`/broker/policies/${input.policyId}`);
    revalidatePath("/broker/policies");
  }
  return result;
}
