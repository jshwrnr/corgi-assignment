import { z } from "zod";

const optional = z.string().min(1).optional();

const schema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DATABASE_URL_UNPOOLED: optional,
  SESSION_SECRET: z.string({ error: "SESSION_SECRET is required" }).min(32, "SESSION_SECRET must be at least 32 characters"),
  // Optional for tests, local runs and previews (Stripe and Resend calls then fail with a clear error); required in
  // production, see REQUIRED_IN_PRODUCTION.
  STRIPE_SECRET_KEY: optional,
  STRIPE_WEBHOOK_SECRET: optional,
  RESEND_API_KEY: optional,
  EMAIL_TO_OVERRIDE: optional,
  /** Set by Vercel: "production", "preview" or "development". */
  VERCEL_ENV: optional,
});

/** A production deployment without these would start, then leave every payment pending and send no email. */
const REQUIRED_IN_PRODUCTION = ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "RESEND_API_KEY", "EMAIL_TO_OVERRIDE"] as const;

export type Env = z.infer<typeof schema>;

export function parseEnv(raw: Record<string, string | undefined>): Env {
  const result = schema.safeParse(raw);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment: ${problems}`);
  }
  const missing = result.data.VERCEL_ENV === "production" ? REQUIRED_IN_PRODUCTION.filter((k) => !result.data[k]) : [];
  if (missing.length > 0) throw new Error(`Invalid environment: production needs ${missing.join(", ")}`);
  return result.data;
}

let cached: Env | undefined;

/** Validated environment, parsed on first use (and at server start, see src/instrumentation.ts). */
export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
