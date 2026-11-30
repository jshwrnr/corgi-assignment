"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { requireUser } from "../auth/current-user";
import { resetDemo } from "../demo/seed-scenario";

export async function resetDemoAction() {
  const user = await requireUser("broker");
  const result = await resetDemo(db, user);
  revalidatePath("/", "layout");
  return result;
}
