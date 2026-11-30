"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { endSession, startSession } from "./current-user";
import { homeFor } from "./home";
import { verifyPassword } from "./password";

const loginSchema = z.object({
  email: z.email().transform((s) => s.trim().toLowerCase()),
  password: z.string().min(1),
});

export type LoginState = { error: string | null };

const GENERIC = "Email or password is incorrect.";

export async function loginAction(input: { email: string; password: string }): Promise<LoginState> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return { error: GENERIC };
  const [user] = await db.select().from(users).where(eq(users.email, parsed.data.email)).limit(1);
  if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) return { error: GENERIC };

  const session = { userId: user.id, role: user.role, customerId: user.customerId, name: user.name, email: user.email };
  await startSession(session);
  redirect(homeFor(session));
}

export async function logoutAction(): Promise<void> {
  await endSession();
  redirect("/login");
}
