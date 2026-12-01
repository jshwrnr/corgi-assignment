"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifier } from "../email";
import { db } from "@/db";
import { requireUser } from "../auth/current-user";
import { issuePolicy } from "../services/policies";
import { getAsOfDateFor } from "../settings";

export async function issuePolicyAction(input: Parameters<typeof issuePolicy>[2]) {
  const user = await requireUser("broker");
  const { date } = await getAsOfDateFor(user);
  const result = await issuePolicy(db, user, input, { asOf: date });
  if (result.ok) {
    const policyId = result.value.policyId;
    after(() => notifier()?.policyIssued(policyId));
    revalidatePath("/broker/policies");
    revalidatePath("/broker/customers");
  }
  return result;
}
