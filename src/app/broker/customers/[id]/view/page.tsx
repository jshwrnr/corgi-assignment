import { redirect } from "next/navigation";

export default async function ViewIndex({ params, searchParams }: PageProps<"/broker/customers/[id]/view">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const policy = typeof sp.policy === "string" ? `?policy=${encodeURIComponent(sp.policy)}` : "";
  redirect(`/broker/customers/${id}/view/coverage${policy}`);
}
