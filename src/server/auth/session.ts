import { jwtVerify, SignJWT } from "jose";
import { z } from "zod";

export const SESSION_COOKIE = "pl_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

const sessionUserSchema = z.object({
  userId: z.string(),
  role: z.enum(["broker", "owner"]),
  customerId: z.string().nullable(),
  /** Brokers: the organization they're working in (they must be a member). Policyholders: null. */
  organizationId: z.string().nullable(),
  name: z.string(),
  email: z.string(),
});
export type SessionUser = z.infer<typeof sessionUserSchema>;

const key = (secret: string) => new TextEncoder().encode(secret);

export async function signSession(user: SessionUser, secret: string): Promise<string> {
  return new SignJWT({ ...user })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(key(secret));
}

export async function verifySession(token: string, secret: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, key(secret), { algorithms: ["HS256"] });
    const parsed = sessionUserSchema.safeParse(payload);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
