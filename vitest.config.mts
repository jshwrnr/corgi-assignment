import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    // Service tests boot an in-memory Postgres (PGlite) per test; that's slow when files run in parallel.
    testTimeout: 30_000,
  },
});
