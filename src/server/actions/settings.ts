"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { requireUser } from "../auth/current-user";
import { setAsOfDate } from "../services/settings";
import { todayInNewYork } from "../settings";

export async function setAsOfDateAction(input: Parameters<typeof setAsOfDate>[2]) {
  const user = await requireUser("broker");
  const result = await setAsOfDate(db, user, input, { today: todayInNewYork() });
  // The header chip and every default date depend on the clock.
  if (result.ok) revalidatePath("/", "layout");
  return result;
}
