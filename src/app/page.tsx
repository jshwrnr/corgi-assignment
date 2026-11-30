import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth/current-user";
import { homeFor } from "@/server/auth/home";

export default async function Home() {
  const user = await getSessionUser();
  redirect(user ? homeFor(user) : "/login");
}
