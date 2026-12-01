"use client";

import { CheckIcon, ChevronsUpDownIcon, LogOutIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import type { CalendarDate } from "@/domain/dates";
import { cn } from "@/lib/utils";
import { logoutAction } from "@/server/auth/actions";
import { switchOrganizationAction } from "@/server/actions/organizations";
import { AsOfChip } from "./as-of-chip";
import { NAVS, type NavKey } from "./nav";
import { NewOrganizationDialog } from "./new-organization-dialog";
import { UNKNOWN_SAVE_ERROR } from "@/lib/dialog-errors";

export interface AppShellProps {
  navKey: NavKey;
  orgName: string;
  /** The organizations the user belongs to (a policyholder's businesses), for the switcher. Without it the name at the top is just a label. */
  organizations?: { list: { id: string; name: string }[]; currentId: string };
  roleLabel: string;
  user: { name: string; email: string };
  asOf: { date: CalendarDate; isOverride: boolean };
  /** Shown above the page on sub-pages (e.g. Billing › PL-2026-…). */
  breadcrumbs?: ReactNode;
  children: ReactNode;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((p) => /^[a-z]/i.test(p))
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

/**
 * The app's frame, after the Design by Ayelet portal's admin: a white sidebar (the organization at the top, the pages,
 * then the signed-in person at the foot), a slim top bar holding the demo clock, and the page in a centred column. On
 * phones the top bar also has the menu button and the organization's name.
 */
export function AppShell({ navKey, orgName, organizations, roleLabel, user, asOf, breadcrumbs, children }: AppShellProps) {
  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader className="p-3">
          {organizations ? (
            <OrganizationSwitcher name={orgName} organizations={organizations} roleLabel={roleLabel} who={navKey} />
          ) : (
            <OrganizationLabel name={orgName} roleLabel={roleLabel} />
          )}
        </SidebarHeader>
        <SidebarContent>
          <NavMenu navKey={navKey} />
        </SidebarContent>
        <SidebarFooter className="gap-1 p-3">
          <UserMenu user={user} />
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        {/* The top bar: just the demo clock on the right (on phones, the menu button and the organization's name too). */}
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 bg-background/60 px-3 backdrop-blur-md sm:px-5">
          <SidebarTrigger className="size-9 md:hidden" />
          <span className="truncate font-semibold md:hidden">{orgName}</span>
          <div className="ml-auto">
            <AsOfChip date={asOf.date} isOverride={asOf.isOverride} canChange={navKey === "broker"} />
          </div>
        </header>
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-5 pt-2 pb-8 sm:px-8">
          {/* A parallel-route slot is always an element, even when its page renders nothing: only take up room when a breadcrumb is there. */}
          <div className="-mb-5 hidden has-[nav]:block">{breadcrumbs}</div>
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

/** The organization's initials in a circle: 32px, or 24px in the switcher's menu. */
function OrganizationLogo({ name, small = false }: { name: string; small?: boolean }) {
  return (
    <span
      className={cn(
        // `!`: a highlighted menu item recolours all its descendants' text (the kit's dropdown item), which would hide the initials.
        "flex shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground!",
        small ? "size-6 text-[0.625rem]" : "size-8 text-xs",
      )}
    >
      {initials(name)}
    </span>
  );
}

/** The organization's name and the viewer's role, as the top of the sidebar shows them. */
function OrganizationName({ name, roleLabel }: { name: string; roleLabel: string }) {
  return (
    <>
      <OrganizationLogo name={name} />
      <span className="grid flex-1 text-left leading-tight">
        <span className="truncate font-semibold">{name}</span>
        <span className="truncate text-xs text-muted-foreground">{roleLabel}</span>
      </span>
    </>
  );
}

/** Just the name, with no menu. */
function OrganizationLabel({ name, roleLabel }: { name: string; roleLabel: string }) {
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <div className="flex h-12 items-center gap-2 p-2 text-sm">
          <OrganizationName name={name} roleLabel={roleLabel} />
        </div>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

/** The section a page belongs to (`/broker/policies/…` → `/broker/policies`): what's left once the organization changes. */
const sectionOf = (pathname: string) => pathname.split("/").slice(0, 3).join("/");

/** The current organization at the top of the sidebar, opening a menu of the user's organizations (shadcn's team switcher). */
function OrganizationSwitcher({ name, organizations, roleLabel, who }: { name: string; organizations: NonNullable<AppShellProps["organizations"]>; roleLabel: string; who: NavKey }) {
  const { isMobile } = useSidebar();
  const router = useRouter();
  const pathname = usePathname();
  const [creating, setCreating] = useState(false);
  const [switching, startSwitch] = useTransition();

  // A page about one record (a policy, a customer) belongs to the old organization, so land on its section's list.
  // (`/portal/billing/<policy>` → `/portal/billing`.)
  const switchTo = (org: { id: string; name: string }) =>
    startSwitch(async () => {
      let res: Awaited<ReturnType<typeof switchOrganizationAction>>;
      try {
        res = await switchOrganizationAction(org.id);
      } catch {
        return void toast.error(UNKNOWN_SAVE_ERROR);
      }
      if (!res.ok) return void toast.error(res.error.message);
      router.push(sectionOf(pathname));
      router.refresh();
    });

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" disabled={switching} className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground">
              <OrganizationName name={name} roleLabel={roleLabel} />
              <ChevronsUpDownIcon className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg" side={isMobile ? "bottom" : "right"} align="start" sideOffset={4}>
            <DropdownMenuGroup>
              <DropdownMenuLabel>Organizations</DropdownMenuLabel>
              {organizations.list.map((org) => (
                <DropdownMenuItem key={org.id} onSelect={() => org.id !== organizations.currentId && switchTo(org)}>
                  <OrganizationLogo name={org.name} small />
                  <span className="truncate">{org.name}</span>
                  {org.id === organizations.currentId && <CheckIcon className="ms-auto" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuItem onSelect={() => setCreating(true)}>
              {/* Centred in the logo's 24px column, so its label lines up with the organizations' names. */}
              <span className="flex size-6 items-center justify-center">
                <PlusIcon />
              </span>
              <span className="font-medium text-muted-foreground">New organization</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <NewOrganizationDialog open={creating} onOpenChange={setCreating} who={who} />
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

/** The role's pages; a page stays current on its sub-pages. */
function NavMenu({ navKey }: { navKey: NavKey }) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  return (
    <SidebarGroup className="px-3">
      <SidebarGroupContent>
        <SidebarMenu className="gap-1">
          {NAVS[navKey].map((item) => (
            <SidebarMenuItem key={item.href}>
              <SidebarMenuButton asChild className="h-9 px-2.5 font-medium" isActive={pathname === item.href || pathname.startsWith(`${item.href}/`)}>
                <Link href={item.href} onClick={() => setOpenMobile(false)}>
                  <item.icon />
                  {item.title}
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

/** The signed-in person at the foot of the sidebar (shadcn's sidebar user menu), with Log out. */
function UserMenu({ user }: { user: AppShellProps["user"] }) {
  const { isMobile } = useSidebar();
  const logout = useRef<HTMLFormElement>(null);
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground">
              <UserAvatar user={user} />
              <Who user={user} />
              <ChevronsUpDownIcon className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="min-w-56 rounded-lg" side={isMobile ? "bottom" : "right"} align="end" sideOffset={4}>
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                <UserAvatar user={user} />
                <Who user={user} />
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => logout.current?.requestSubmit()}>
              <LogOutIcon /> Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <form ref={logout} action={logoutAction} className="hidden" />
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

function UserAvatar({ user }: { user: AppShellProps["user"] }) {
  return (
    <Avatar>
      <AvatarFallback className="bg-sidebar-accent text-xs font-semibold text-sidebar-accent-foreground">{initials(user.name)}</AvatarFallback>
    </Avatar>
  );
}

/** A person's name and email, as the user menu shows them. */
function Who({ user }: { user: AppShellProps["user"] }) {
  return (
    <div className="grid min-w-0 flex-1 text-left text-sm leading-tight">
      <span className="truncate font-semibold">{user.name || user.email}</span>
      <span className="truncate text-xs text-muted-foreground">{user.email}</span>
    </div>
  );
}
