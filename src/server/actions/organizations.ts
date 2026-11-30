"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { requireUser, startSession } from "../auth/current-user";
import { createOrganization, sessionIn, switchOrganization } from "../services/organizations";

/** Creates the organization (a policyholder's: a business) and moves the session into it. */
export async function createOrganizationAction(input: Parameters<typeof createOrganization>[2]) {
  const user = await requireUser();
  const result = await createOrganization(db, user, input);
  if (result.ok) {
    await startSession(sessionIn(user, result.value.id));
    revalidatePath("/", "layout");
  }
  return result;
}

/** Moves the session into another organization (a policyholder's: business) the user belongs to. */
export async function switchOrganizationAction(id: string) {
  const user = await requireUser();
  const result = await switchOrganization(db, user, id);
  if (!result.ok) return result;
  await startSession(result.value);
  revalidatePath("/", "layout");
  return { ok: true as const, value: { id } };
}
