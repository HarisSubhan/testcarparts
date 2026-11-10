import { useEffect, useMemo, useState } from "react";
import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { NAV_GROUPS, NAV_ITEMS } from "@/lib/nav";
import { useAuth } from "@/hooks/use-auth";
import { useSettings } from "@/hooks/use-settings";
import { useTheme, ACCENTS, ACCENT_SWATCH } from "@/lib/theme";
import { BrandMark } from "@/components/app/brand-mark";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { GlobalSearch } from "@/components/app/global-search";
import { initials } from "@/lib/format";
import { Menu, Moon, Sun, LogOut, User as UserIcon, Palette, PanelLeftClose, PanelLeft } from "lucide-react";

function NavList({ onNavigate, collapsed = false }: { onNavigate?: () => void; collapsed?: boolean }) {
  const { can } = useAuth();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <nav className="space-y-5 px-3 pb-6">
      {NAV_GROUPS.map((group) => {
        const items = NAV_ITEMS.filter((i) => i.group === group && can(i.module, "view"));
        if (!items.length) return null;
        return (
          <div key={group}>
            {!collapsed ? (
              <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-sidebar-muted/80">
                {group}
              </p>
            ) : null}
            <div className="space-y-0.5">
              {items.map((item) => {
                const active = pathname === item.to || pathname.startsWith(item.to + "/");
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={onNavigate}
                    title={item.label}
                    className={cn(
                      "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200",
                      active
                        ? "bg-sidebar-accent text-sidebar-accent-foreground nav-active-glow"
                        : "text-sidebar-muted hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                      collapsed && "justify-center px-2",
                    )}
                  >
                    <span
                      className={cn(
                        "absolute left-0 h-6 w-1 rounded-r-full transition-all duration-300",
                        active ? "brand-gradient opacity-100" : "opacity-0",
                      )}
                    />
                    <item.icon
                      className={cn("size-[18px] shrink-0 transition-transform", active && "scale-110 text-primary")}
                    />
                    {!collapsed ? <span className="truncate">{item.label}</span> : null}
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );
}

function Brand({ collapsed }: { collapsed?: boolean }) {
  const { data: settings } = useSettings();
  return (
    <div className={cn("flex items-center gap-3 px-5 py-5", collapsed && "justify-center px-2")}>
      {settings?.logo_data ? (
        <img src={settings.logo_data} alt="Company logo" className="size-10 rounded-xl object-contain" />
      ) : (
        <BrandMark className="size-10 shrink-0" />
      )}
      {!collapsed ? (
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold leading-tight">{settings?.company_name ?? "AutoParts POS"}</p>
          <p className="text-[11px] text-sidebar-muted">AI Auto Parts ERP</p>
        </div>
      ) : null}
    </div>
  );
}

export function AppShell() {
  const { profile, roles, signOut } = useAuth();
  const { mode, toggleMode, accent, setAccent } = useTheme();
  const { data: settings } = useSettings();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (settings?.accent_color && ACCENTS.includes(settings.accent_color as never)) {
      const stored = localStorage.getItem("apos.accent");
      if (!stored) setAccent(settings.accent_color as never);
    }
  }, [settings?.accent_color, setAccent]);

  const roleLabel = useMemo(() => (roles[0] ?? "user").replace("_", " "), [roles]);

  return (
    <div className="relative z-10 flex min-h-screen">
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-sidebar-border sidebar-surface transition-[width] duration-300 lg:flex",
          collapsed ? "w-[76px]" : "w-[264px]",
        )}
      >
        <Brand collapsed={collapsed} />
        <ScrollArea className="flex-1">
          <NavList collapsed={collapsed} />
        </ScrollArea>
        <div className="border-t border-sidebar-border p-3">
          <Button variant="ghost" size="sm" className="w-full justify-center text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" onClick={() => setCollapsed(!collapsed)}>
            {collapsed ? <PanelLeft className="size-4" /> : <PanelLeftClose className="size-4" />}
            {!collapsed ? <span className="ml-2 text-xs">Collapse</span> : null}
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-border bg-background/70 backdrop-blur-xl">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="lg:hidden">
                  <Menu className="size-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="sidebar-surface w-[280px] border-sidebar-border p-0">
                <SheetTitle className="sr-only">Navigation</SheetTitle>
                <Brand />
                <ScrollArea className="h-[calc(100vh-88px)]">
                  <NavList onNavigate={() => setMobileOpen(false)} />
                </ScrollArea>
              </SheetContent>
            </Sheet>

            <GlobalSearch />

            <div className="ml-auto flex items-center gap-1.5">
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleMode}
                aria-label="Toggle theme"
                className="relative overflow-hidden"
              >
                <Sun
                  className={cn(
                    "size-[18px] transition-all duration-500",
                    mode === "dark" ? "rotate-90 scale-0 opacity-0" : "rotate-0 scale-100",
                  )}
                />
                <Moon
                  className={cn(
                    "absolute size-[18px] transition-all duration-500",
                    mode === "dark" ? "rotate-0 scale-100" : "-rotate-90 scale-0 opacity-0",
                  )}
                />
              </Button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="Accent colour">
                    <Palette className="size-[18px]" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuLabel>Accent colour</DropdownMenuLabel>
                  <div className="grid grid-cols-3 gap-2 p-2">
                    {ACCENTS.map((a) => (
                      <button
                        key={a}
                        onClick={() => setAccent(a)}
                        aria-label={a}
                        className={cn(
                          "size-8 rounded-lg border-2 transition-transform hover:scale-110",
                          accent === a ? "border-foreground" : "border-transparent",
                        )}
                        style={{ background: ACCENT_SWATCH[a] }}
                      />
                    ))}
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-2 rounded-xl px-2 py-1.5 transition-colors hover:bg-accent">
                    <Avatar className="size-8">
                      <AvatarFallback className="brand-gradient text-xs font-semibold text-primary-foreground">
                        {initials(profile?.full_name || profile?.username)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="hidden text-left sm:block">
                      <p className="text-xs font-semibold leading-tight">{profile?.username ?? "User"}</p>
                      <p className="text-[10px] capitalize text-muted-foreground">{roleLabel}</p>
                    </div>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuLabel className="font-normal">
                    <p className="text-sm font-semibold">{profile?.full_name || profile?.username}</p>
                    <p className="text-xs capitalize text-muted-foreground">{roleLabel}</p>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => void navigate({ to: "/settings" })}>
                    <UserIcon className="mr-2 size-4" /> My account
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onClick={() => void signOut()}
                  >
                    <LogOut className="mr-2 size-4" /> Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
