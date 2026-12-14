import {
  BookOpen,
  Calendar,
  CalendarCheck,
  Compass,
  Database,
  Download,
  FileSearch,
  Gauge,
  Handshake,
  Inbox,
  LayoutDashboard,
  PlusCircle,
  type LucideIcon,
  Rss,
  Scale,
  ShieldAlert,
  Sparkles,
  Tag,
  Ticket,
  User,
  Users,
  Wallet,
} from "lucide-react";

import type { TranslationKey } from "@/i18n";

// Single source of truth for per-surface navigation (ADR-062). Adding a screen = adding a
// NavItem here; the AppShell renders it in the right metaphor (bottom tab bar / sidebar). `to`
// is relative to the surface root so the same item works under `/app`, `/partner`, `/admin`.
export type Surface = "app" | "partner" | "admin";

export interface NavItem {
  /** Path relative to the surface root. "" is the surface index. With `children`, used only as a
   * stable id (the parent is a collapsible group header, not a link). */
  to: string;
  labelKey: TranslationKey;
  icon: LucideIcon;
  /** Match exactly (use for the index entry so it isn't active on every child). */
  end?: boolean;
  /** Sub-items rendered as a collapsible group in the sidebar (ADR-062). */
  children?: NavItem[];
}

// end-user — mobile-first bottom tab bar (≤5 primary; overflow folds into a menu later).
export const APP_NAV: NavItem[] = [
  { to: "", labelKey: "nav.app.discover", icon: Compass, end: true },
  {
    to: "registrations",
    labelKey: "nav.app.registrations",
    icon: CalendarCheck,
  },
  { to: "connections", labelKey: "nav.app.connections", icon: Users },
  { to: "offers", labelKey: "nav.app.offers", icon: Tag },
  { to: "profile", labelKey: "nav.app.profile", icon: User },
];

// partner — sidebar/drawer (rail on lg+, panel on mobile). team/profile screens are deferred
// (no content yet); account actions live in the AccountMenu.
export const PARTNER_NAV: NavItem[] = [
  {
    to: "",
    labelKey: "nav.partner.dashboard",
    icon: LayoutDashboard,
    end: true,
  },
  { to: "create", labelKey: "nav.create", icon: PlusCircle },
  { to: "events", labelKey: "nav.partner.events", icon: Calendar },
  { to: "offers", labelKey: "nav.partner.offers", icon: Tag },
  { to: "coupons", labelKey: "nav.partner.coupons", icon: Ticket },
  { to: "partnership", labelKey: "nav.partner.partnership", icon: BookOpen },
  { to: "payments", labelKey: "nav.partner.payments", icon: Wallet },
  { to: "exports", labelKey: "nav.exports", icon: Download },
  { to: "profile", labelKey: "nav.partner.profile", icon: User },
];

// backoffice — collapsible sidebar. Maps to the routes Phase B extracts from today's tabs +
// the `gestion` block (ADR-062). `promos` arrives once its screen exists.
export const ADMIN_NAV: NavItem[] = [
  { to: "", labelKey: "nav.admin.dashboard", icon: Gauge, end: true },
  { to: "create", labelKey: "nav.create", icon: PlusCircle },
  { to: "payments", labelKey: "nav.admin.payments", icon: Wallet },
  { to: "matching", labelKey: "nav.admin.matching", icon: Users },
  {
    to: "recommendations",
    labelKey: "nav.admin.recommendations",
    icon: Sparkles,
  },
  { to: "members", labelKey: "nav.admin.members", icon: User },
  { to: "audit", labelKey: "nav.admin.audit", icon: FileSearch },
  { to: "events", labelKey: "nav.admin.events", icon: Calendar },
  { to: "offers", labelKey: "nav.admin.offers", icon: Tag },
  { to: "partners", labelKey: "nav.admin.partners", icon: Handshake },
  { to: "legal", labelKey: "nav.legal", icon: Scale },
  { to: "exports", labelKey: "nav.exports", icon: Download },
  {
    to: "scraping",
    labelKey: "nav.admin.scraping",
    icon: Rss,
    children: [
      { to: "scraping", labelKey: "nav.admin.scraped", icon: Inbox },
      { to: "sources", labelKey: "nav.admin.sources", icon: Database },
    ],
  },
  { to: "moderation", labelKey: "nav.admin.moderation", icon: ShieldAlert },
];

export const NAV_BY_SURFACE: Record<Surface, NavItem[]> = {
  app: APP_NAV,
  partner: PARTNER_NAV,
  admin: ADMIN_NAV,
};
