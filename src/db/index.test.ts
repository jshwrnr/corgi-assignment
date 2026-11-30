import { expect, test, vi } from "vitest";

test("importing the db module doesn't need env vars (the build imports it with none)", async () => {
  vi.stubEnv("DATABASE_URL", undefined as unknown as string);
  vi.stubEnv("SESSION_SECRET", undefined as unknown as string);
  vi.resetModules();
  await expect(import("./index")).resolves.toHaveProperty("db");
  vi.unstubAllEnvs();
});
