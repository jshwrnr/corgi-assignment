import { getEnv } from "./env";

/** Runs once when a server starts: a deployment with missing or invalid settings fails now, not on the first payment. */
export function register() {
  getEnv();
}
