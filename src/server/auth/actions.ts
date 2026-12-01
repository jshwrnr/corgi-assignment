"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { customerMembers } from "@/db/schema";
import { defaultBusinessId, defaultOrganizationId } from "../services/organizations";
import { endSession, startSession } from "./current-user";
import { homeFor } from "./home";
import { authenticate } from "./login";

const loginSchema = z.object({
  email: z.email().transform((s) => s.trim().toLowerCase()),
  password: z.string().min(1),
});

export type LoginState = { error: string | null };

const GENERIC = "Email or password is incorrect.";

/** The caller's address, as Vercel reports it (the first hop of x-forwarded-for). */
async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export async function loginAction(input: { email: string; password: string }): Promise<LoginState> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return { error: GENERIC };
  const auth = await authenticate(db, { ...parsed.data, ip: await clientIp() });
  if (!auth.ok) return { error: auth.error.message };
  const user = auth.value;

  // Brokers start in their oldest organization; the sidebar's switcher moves between the others.
  const organizationId = user.role === "broker" ? await defaultOrganizationId(db, user.id) : null;
  if (user.role === "broker" && !organizationId) return { error: "This account isn't part of an organization yet. Ask a colleague to add you." };

  // Policyholders start in their oldest business; the sidebar's switcher moves between the others. Accounts made before
  // businesses had members (or by an older build) belong to the business they were made for.
  if (user.role === "owner" && user.customerId) await db.insert(customerMembers).values({ customerId: user.customerId, userId: user.id }).onConflictDoNothing();
  const customerId = user.role === "owner" ? await defaultBusinessId(db, user.id) : null;
  if (user.role === "owner" && !customerId) return { error: "This account isn't linked to a business yet. Ask your broker to add you." };

  const session = { userId: user.id, role: user.role, customerId, organizationId, name: user.name, email: user.email };
  await startSession(session);
  redirect(homeFor(session));
}

export async function logoutAction(): Promise<void> {
  await endSession();
  redirect("/login");
}
