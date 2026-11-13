import { Link, useNavigate } from "react-router";

import type { Surface } from "@/components/shell/nav-config";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/ui/user-avatar";
import type { Locale } from "@/i18n";
import { LOCALES, useTranslation } from "@/i18n";
import { useMe } from "@/lib/queries";
import { useAuth } from "@/providers/auth";

// Account dropdown shared by all surfaces (ADR-062/063): an Avatar trigger opening email,
// role-gated cross-surface links, language, and sign-out. Centralizes what was inlined 3×.
// The parent owns locale persistence to the account via `onLocaleChange` (LanguageSwitcher's
// previous role); the dropdown also flips the UI locale locally.
export function AccountMenu({
  surface,
  onLocaleChange,
}: {
  surface: Surface;
  onLocaleChange?: (locale: Locale) => void;
}) {
  const { hasRole, signOut } = useAuth();
  const navigate = useNavigate();
  const { t, locale, setLocale } = useTranslation();
  const me = useMe();
  const email = me.data?.email ?? "";

  const canPartner = hasRole("partner_admin") || hasRole("partner_member");
  const canAdmin = hasRole("admin") || hasRole("super_admin");
  // A pure partner account has no member app to visit — no subscription, nothing to discover —
  // so offering the link only sent them into the 402 gate and read as a bug (client feedback
  // 2026-08-17). Staff keep it: they need to check the member surface.
  const canApp = canAdmin || !canPartner;

  function pickLocale(next: string) {
    const loc = next as Locale;
    setLocale(loc);
    onLocaleChange?.(loc);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-testid="account-menu"
          aria-label={t("nav.app.profile")}
          className="rounded-full outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <UserAvatar
            name={me.data?.display_name ?? ""}
            src={me.data?.avatar_url}
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {email && (
          <DropdownMenuLabel className="truncate font-normal text-muted-foreground">
            {email}
          </DropdownMenuLabel>
        )}

        {surface !== "app" && canApp && (
          <DropdownMenuItem asChild>
            <Link to="/app">{t("nav.app")}</Link>
          </DropdownMenuItem>
        )}
        {surface !== "partner" && canPartner && (
          <DropdownMenuItem asChild>
            <Link to="/partner">{t("nav.partner")}</Link>
          </DropdownMenuItem>
        )}
        {surface !== "admin" && canAdmin && (
          <DropdownMenuItem asChild>
            <Link to="/admin">{t("nav.admin")}</Link>
          </DropdownMenuItem>
        )}

        {/* Members change language from their profile only (ADR-090); staff keep it here. */}
        {surface === "app" ? (
          <DropdownMenuItem asChild>
            <Link to="/app/profile">{t("nav.app.profile")}</Link>
          </DropdownMenuItem>
        ) : (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
              {t("language.label")}
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup value={locale} onValueChange={pickLocale}>
              {LOCALES.map((l) => (
                <DropdownMenuRadioItem key={l} value={l}>
                  {l.toUpperCase()}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </>
        )}

        <DropdownMenuSeparator />
        <DropdownMenuItem
          data-testid="sign-out"
          onSelect={() =>
            void signOut().then(() => navigate("/", { replace: true }))
          }
        >
          {t("nav.signout")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
