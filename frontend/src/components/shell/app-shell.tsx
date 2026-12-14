import * as React from "react";
import { ChevronDown, Menu, X } from "lucide-react";
import { NavLink, Outlet, useLocation } from "react-router";

import { AccountMenu } from "@/components/shell/account-menu";
import type { NavItem, Surface } from "@/components/shell/nav-config";
import { LegalGate } from "@/components/legal/legal-gate";
import { SiteFooter } from "@/components/shell/site-footer";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import type { Locale } from "@/i18n";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";

// Responsive shell shared by the three surfaces (ADR-062). Header (title + AccountMenu) is common;
// the nav metaphor pivots on `md`/`lg`: end-user → bottom tab bar (mobile) / top nav (md+);
// partner & admin → collapsible sidebar (lg+) / slide-in drawer (mobile). DS-independent — styled
// with the existing semantic tokens; the design system swaps in later via app.css (no JSX change).
// As a layout route it renders <Outlet/>; `children` is accepted for composition and tests.
export function AppShell({
  surface,
  title,
  nav,
  onLocaleChange,
  children,
}: {
  surface: Surface;
  title: string;
  nav: NavItem[];
  onLocaleChange?: (locale: Locale) => void;
  children?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const usesSidebar = surface !== "app";
  // Only fall back to the route Outlet when no `children` prop was passed at all. A layout that
  // *does* pass children (e.g. PartnerShell while its context loads → null) must render those —
  // never the context-less Outlet, which would mount a child that reads useOutletContext() → crash.
  const body = children === undefined ? <Outlet /> : children;

  return (
    <div data-testid="app-root" className="flex min-h-screen flex-col">
      {/* A new CGU/CGV version to accept blocks every surface until accepted (ADR-103). */}
      <LegalGate />
      <header className="sticky top-0 z-30 border-b bg-background">
        <div className="container flex h-14 items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {usesSidebar && (
              <Button
                size="icon"
                variant="ghost"
                aria-label={t("shell.menu")}
                aria-expanded={drawerOpen}
                className="lg:hidden"
                onClick={() => setDrawerOpen((v) => !v)}
              >
                {drawerOpen ? (
                  <X className="h-5 w-5" />
                ) : (
                  <Menu className="h-5 w-5" />
                )}
              </Button>
            )}
            {/* The logo IS the heading: its alt provides the accessible name, so the
                required visible "NewHere" heading (E2E, ADR-061) is preserved without a
                redundant wordmark. Partner/admin keep their surface suffix. */}
            <h1 className="flex items-center gap-2 text-lg font-bold">
              <img
                src="/logo-newhere.png"
                alt="NewHere"
                className="h-7 w-auto"
              />
              {title.replace(/^NewHere\s*/, "") && (
                <span className="font-serif text-base text-muted-foreground">
                  {title.replace(/^NewHere\s*/, "")}
                </span>
              )}
            </h1>
            {/* end-user: horizontal top nav on md+ */}
            {!usesSidebar && (
              <nav
                data-testid="surface-nav"
                className="ml-4 hidden items-center gap-1 md:flex"
              >
                {nav.map((item) => (
                  <TopNavLink key={item.to} item={item} />
                ))}
              </nav>
            )}
          </div>
          <AccountMenu surface={surface} onLocaleChange={onLocaleChange} />
        </div>
      </header>

      {usesSidebar ? (
        <div className="container flex flex-1 gap-6 py-6">
          {/* Pinned rail on lg+ */}
          <aside className="hidden w-52 shrink-0 lg:block">
            <nav data-testid="surface-nav" className="space-y-1">
              {nav.map((item) =>
                item.children ? (
                  <SidebarNavGroup
                    key={item.to}
                    item={item}
                    surface={surface}
                  />
                ) : (
                  <SidebarNavLink key={item.to} item={item} />
                ),
              )}
            </nav>
          </aside>

          {/* Mobile drawer */}
          {drawerOpen && (
            <div className="fixed inset-0 z-40 lg:hidden">
              <button
                aria-label={t("shell.menu")}
                className="absolute inset-0 bg-foreground/40"
                onClick={() => setDrawerOpen(false)}
              />
              <nav
                data-testid="surface-nav-mobile"
                className="absolute inset-y-0 left-0 w-64 space-y-1 overflow-y-auto border-r bg-background p-4 pt-16"
              >
                {nav.map((item) =>
                  item.children ? (
                    <SidebarNavGroup
                      key={item.to}
                      item={item}
                      surface={surface}
                      onNavigate={() => setDrawerOpen(false)}
                    />
                  ) : (
                    <SidebarNavLink
                      key={item.to}
                      item={item}
                      onNavigate={() => setDrawerOpen(false)}
                    />
                  ),
                )}
              </nav>
            </div>
          )}

          <main className="min-w-0 flex-1">{body}</main>
        </div>
      ) : (
        <>
          <main className="container flex-1 py-6 pb-20 md:pb-6">{body}</main>
          {/* end-user: fixed bottom tab bar on mobile only */}
          <nav
            data-testid="surface-nav-mobile"
            className="fixed inset-x-0 bottom-0 z-30 grid grid-flow-col border-t bg-background md:hidden"
          >
            {nav.map((item) => (
              <TabBarLink key={item.to} item={item} />
            ))}
          </nav>
        </>
      )}
      {/* Terms and contact were reachable from nowhere in the app (client feedback
          2026-08-17). Sits above the mobile tab bar, hence the bottom padding. */}
      <div className="pb-16 md:pb-0">
        <SiteFooter />
      </div>
    </div>
  );
}

function TopNavLink({ item }: { item: NavItem }) {
  const { t } = useTranslation();
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cn(
          "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
          isActive
            ? "bg-secondary text-secondary-foreground"
            : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
        )
      }
    >
      <Icon className="h-4 w-4" />
      {t(item.labelKey)}
    </NavLink>
  );
}

function SidebarNavLink({
  item,
  onNavigate,
}: {
  item: NavItem;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors",
          isActive
            ? "bg-secondary text-secondary-foreground"
            : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
        )
      }
    >
      <Icon className="h-4 w-4 shrink-0" />
      {t(item.labelKey)}
    </NavLink>
  );
}

// Collapsible nav group (ADR-062): a parent header that expands to its sub-items. Auto-opens when
// a child route is active so the current screen is always revealed. Sidebar/drawer only.
function SidebarNavGroup({
  item,
  surface,
  onNavigate,
}: {
  item: NavItem;
  surface: Surface;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const Icon = item.icon;
  const children = item.children ?? [];
  const childActive = children.some((c) => {
    const full = `/${surface}/${c.to}`;
    return pathname === full || pathname.startsWith(`${full}/`);
  });
  const [open, setOpen] = React.useState(childActive);
  React.useEffect(() => {
    if (childActive) setOpen(true);
  }, [childActive]);

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger
        className={cn(
          "flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors",
          childActive
            ? "text-foreground"
            : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
        )}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className="flex-1 text-left">{t(item.labelKey)}</span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 transition-transform",
            open && "rotate-180",
          )}
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-1 space-y-1 pl-4">
        {children.map((child) => (
          <SidebarNavLink key={child.to} item={child} onNavigate={onNavigate} />
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}

function TabBarLink({ item }: { item: NavItem }) {
  const { t } = useTranslation();
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cn(
          "flex flex-col items-center justify-center gap-0.5 py-2 text-xs font-medium transition-colors",
          isActive ? "text-primary" : "text-muted-foreground",
        )
      }
    >
      <Icon className="h-5 w-5" />
      {t(item.labelKey)}
    </NavLink>
  );
}
