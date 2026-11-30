import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BillingListBody } from "@/components/portal/pages";
import { findPolicy } from "@/components/portal/pick-policy";
import { loadOwnPortal } from "@/server/portal-page";

export const metadata: Metadata = { title: "Billing" };

export default async function BillingPage({ searchParams }: PageProps<"/portal/billing">) {
  const [portal, params] = await Promise.all([loadOwnPortal(), searchParams]);
  // Old links (`/portal/billing?policy=…`) open that policy's billing page.
  if (typeof params.policy === "string" && findPolicy(portal, params.policy)) {
    const checkout = typeof params.checkout === "string" ? `?checkout=${encodeURIComponent(params.checkout)}` : "";
    redirect(`/portal/billing/${params.policy}${checkout}`);
  }
  return <BillingListBody portal={portal} basePath="/portal" />;
}
