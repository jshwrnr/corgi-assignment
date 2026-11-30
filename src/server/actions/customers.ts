"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { requireUser } from "../auth/current-user";
import { createCustomer } from "../services/customers";

export async function createCustomerAction(input: Parameters<typeof createCustomer>[2]) {
  const user = await requireUser("broker");
  const result = await createCustomer(db, user, input);
  if (result.ok) revalidatePath("/broker/customers");
  return result;
}
