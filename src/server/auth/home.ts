import type { SessionUser } from "./session";

export function homeFor(user: Pick<SessionUser, "role">): string {
  return user.role === "broker" ? "/broker/policies" : "/portal/coverage";
}
