"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { requireUser } from "../auth/current-user";
import { issuePolicy } from "../services/policies";
import { getAsOfDate } from "../settings";

export async function issuePolicyAction(input: Parameters<typeof issuePolicy>[2]) {
  const user = await requireUser("broker");
  const { date } = await getAsOfDate();
  const result = await issuePolicy(db, user, input, { asOf: date });
  if (result.ok) {
    revalidatePath("/broker/policies");
    revalidatePath("/broker/customers");
  }
  return result;
}
