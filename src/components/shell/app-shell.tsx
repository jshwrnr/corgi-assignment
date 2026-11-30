"use client";

import { ChevronsUpDown, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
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
  SidebarGroupLabel,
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
import { logoutAction } from "@/server/auth/actions";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { AsOfChip } from "./as-of-chip";
import { NAVS, type NavKey } from "./nav";

export interface AppShellProps {
  navKey: NavKey;
  orgName: string;
  roleLabel: string;
  user: { name: string; email: string };
  asOf: { date: CalendarDate; isOverride: boolean };
  /** Shown in the header next to the sidebar toggle on sub-pages (e.g. Billing › PL-2026-…). */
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

function UserIdentity({ user }: { user: AppShellProps["user"] }) {
  return (
    <>
      <Avatar className="size-8">
        <AvatarFallback className="bg-primary/10 text-xs font-medium text-[#1d4ed8]">
          {initials(user.name)}
        </AvatarFallback>
      </Avatar>
      <div className="grid flex-1 text-left text-sm leading-tight">
        <span className="truncate font-medium">{user.name}</span>
        <span className="truncate text-xs text-muted-foreground">{user.email}</span>
      </div>
    </>
  );
}

function NavUser({ user }: { user: AppShellProps["user"] }) {
  const { isMobile } = useSidebar();

  return (
    <SidebarMenuItem>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <SidebarMenuButton
            size="lg"
            className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
          >
            <UserIdentity user={user} />
            <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
          </SidebarMenuButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
          side={isMobile ? "bottom" : "right"}
          align="end"
          sideOffset={4}
        >
          <DropdownMenuLabel className="p-0 font-normal text-foreground">
            <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
              <UserIdentity user={user} />
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <form action={logoutAction}>
            <DropdownMenuItem asChild>
              <button type="submit" className="w-full">
                <LogOut />
                Log out
              </button>
            </DropdownMenuItem>
          </form>
        </DropdownMenuContent>
      </DropdownMenu>
    </SidebarMenuItem>
  );
}

export function AppShell({ navKey, orgName, roleLabel, user, asOf, breadcrumbs, children }: AppShellProps) {
  const pathname = usePathname();
  const nav = NAVS[navKey];
  const current = nav.find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));

  return (
    <SidebarProvider className="h-svh overflow-hidden">
      <Sidebar variant="inset">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" className="cursor-default hover:bg-transparent active:bg-transparent">
                <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground">
                  {initials(orgName)}
                </div>
                <div className="grid flex-1 text-left leading-tight">
                  <span className="truncate text-sm font-medium">{orgName}</span>
                  <span className="truncate text-xs text-muted-foreground">{roleLabel}</span>
                </div>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel className="uppercase tracking-wide">Insurance</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {nav.map((item) => (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton asChild isActive={current?.href === item.href}>
                      <Link href={item.href}>
                        <item.icon />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenu>
            <NavUser user={user} />
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      {/* The window never scrolls: only the content area below the header does, with an overlay scrollbar,
          so page width doesn't jump between scrollable and short pages. */}
      <SidebarInset className="min-h-0 overflow-hidden bg-background">
        <header className="flex h-16 shrink-0 items-center gap-2 px-4">
          <SidebarTrigger className="-ml-1" />
          {/* A parallel-route slot is always an element, even when its page renders nothing: only show the divider when a breadcrumb is there. */}
          <div className="hidden min-w-0 items-center has-[nav]:flex">
            <Separator orientation="vertical" className="mr-3 data-[orientation=vertical]:h-4" />
            {breadcrumbs}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <AsOfChip date={asOf.date} isOverride={asOf.isOverride} canChange={navKey === "broker"} />
          </div>
        </header>
        <ScrollArea className="min-h-0 flex-1">
          <div className="p-4 md:p-6">
            <div className="mx-auto w-full max-w-5xl space-y-6">{children}</div>
          </div>
        </ScrollArea>
      </SidebarInset>
    </SidebarProvider>
  );
}
