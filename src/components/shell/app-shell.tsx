"use client";

import { CheckIcon, ChevronsUpDownIcon, LogOutIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useRef } from "react";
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
import { AsOfMenuItem } from "./as-of-chip";
import { NAVS, type NavKey } from "./nav";

export interface AppShellProps {
  navKey: NavKey;
  orgName: string;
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
 * then the demo clock and the signed-in person at the foot), and the page in a centred column. On phones a bar with
 * the menu button and the organization's name sits above the page.
 */
export function AppShell({ navKey, orgName, roleLabel, user, asOf, breadcrumbs, children }: AppShellProps) {
  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader className="p-3">
          <OrganizationSwitcher name={orgName} roleLabel={roleLabel} />
        </SidebarHeader>
        <SidebarContent>
          <NavMenu navKey={navKey} />
        </SidebarContent>
        <SidebarFooter className="gap-1 p-3">
          <SidebarMenu>
            <AsOfMenuItem date={asOf.date} isOverride={asOf.isOverride} canChange={navKey === "broker"} />
          </SidebarMenu>
          <UserMenu user={user} />
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <div className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/90 px-3 backdrop-blur md:hidden">
          <SidebarTrigger className="size-9" />
          <span className="truncate font-semibold">{orgName}</span>
        </div>
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-5 py-8 sm:px-8">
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

/** The current organization at the top of the sidebar, opening a menu of organizations (shadcn's team switcher). */
function OrganizationSwitcher({ name, roleLabel }: { name: string; roleLabel: string }) {
  const { isMobile } = useSidebar();
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground">
              <OrganizationLogo name={name} />
              <span className="grid flex-1 text-left leading-tight">
                <span className="truncate font-semibold">{name}</span>
                <span className="truncate text-xs text-muted-foreground">{roleLabel}</span>
              </span>
              <ChevronsUpDownIcon className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg" side={isMobile ? "bottom" : "right"} align="start" sideOffset={4}>
            <DropdownMenuGroup>
              <DropdownMenuLabel>Organizations</DropdownMenuLabel>
              <DropdownMenuItem>
                <OrganizationLogo name={name} small />
                <span className="truncate">{name}</span>
                <CheckIcon className="ms-auto" />
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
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
