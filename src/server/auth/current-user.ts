import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { getEnv } from "@/env";
import { sessionStillValid } from "./session-check";
import { homeFor } from "./home";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, type SessionUser, signSession, verifySession } from "./session";

export async function getSessionUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = token ? await verifySession(token, getEnv().SESSION_SECRET) : null;
  // After Reset demo an owner's cookie can point at a deleted user: treat it as logged out.
  return user && (await sessionStillValid(db, user)) ? user : null;
}

/** Server-side gate for pages, layouts and actions. Redirects instead of returning when not allowed. */
export async function requireUser(role?: SessionUser["role"]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (role && user.role !== role) redirect(homeFor(user));
  return user;
}

export async function startSession(user: SessionUser): Promise<void> {
  const token = await signSession(user, getEnv().SESSION_SECRET);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function endSession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}
