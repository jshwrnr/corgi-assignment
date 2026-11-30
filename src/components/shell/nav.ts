import { CreditCard, Files, type LucideIcon, Plug, Settings, ShieldCheck, Signature, Users } from "lucide-react";

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
}

export const OWNER_NAV: NavItem[] = [
  { title: "Coverage", href: "/portal/coverage", icon: ShieldCheck },
  { title: "Endorsements", href: "/portal/endorsements", icon: Signature },
  { title: "Billing", href: "/portal/billing", icon: CreditCard },
  { title: "Documents", href: "/portal/documents", icon: Files },
];

export const BROKER_NAV: NavItem[] = [
  { title: "Customers", href: "/broker/customers", icon: Users },
  { title: "Policies", href: "/broker/policies", icon: ShieldCheck },
  { title: "Integrations", href: "/broker/integrations", icon: Plug },
  { title: "Settings", href: "/broker/settings", icon: Settings },
];

export type NavKey = "owner" | "broker";
export const NAVS: Record<NavKey, NavItem[]> = { owner: OWNER_NAV, broker: BROKER_NAV };
