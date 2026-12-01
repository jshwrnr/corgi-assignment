import { z } from "zod";

const optional = z.string().min(1).optional();

const schema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DATABASE_URL_UNPOOLED: optional,
  SESSION_SECRET: z.string({ error: "SESSION_SECRET is required" }).min(32, "SESSION_SECRET must be at least 32 characters"),
  // Optional so tests and local runs work without them; Stripe and Resend calls fail with a clear error when one is missing.
  STRIPE_SECRET_KEY: optional,
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: optional,
  STRIPE_WEBHOOK_SECRET: optional,
  RESEND_API_KEY: optional,
  EMAIL_TO_OVERRIDE: optional,
});

export type Env = z.infer<typeof schema>;

export function parseEnv(raw: Record<string, string | undefined>): Env {
  const result = schema.safeParse(raw);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment: ${problems}`);
  }
  return result.data;
}

let cached: Env | undefined;

/** Validated environment, parsed on first use. */
export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
