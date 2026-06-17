import { Link } from "react-router";

import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n";
import { useTranslation } from "@/i18n";
import { useMe } from "@/lib/queries";
import { useAuth } from "@/providers/auth";
import type { Surface } from "@/components/shell/nav-config";

// Centralizes the account block previously inlined in app/partner/admin headers (ADR-062):
// signed-in email, language switcher, role-gated cross-surface links, sign-out. DS-independent
// for now (plain markup); it becomes a shadcn DropdownMenu + Avatar in the primitives step
// without changing this API. The parent owns locale persistence via `onLocaleChange`.
export function AccountMenu({
  surface,
  onLocaleChange,
}: {
  surface: Surface;
  onLocaleChange?: (locale: Locale) => void;
}) {
  const { hasRole, signOut } = useAuth();
  const { t } = useTranslation();
  const me = useMe();

  const canPartner = hasRole("partner_admin") || hasRole("partner_member");
  const canAdmin = hasRole("admin") || hasRole("super_admin");

  return (
    <div
      data-testid="account-menu"
      className="flex items-center gap-3 text-sm"
    >
      {me.data?.email && (
        <span className="hidden text-muted-foreground sm:inline">
          {me.data.email}
        </span>
      )}
      <LanguageSwitcher onChange={onLocaleChange} />

      {surface !== "app" && (
        <Link
          to="/app"
          className="text-primary underline-offset-4 hover:underline"
        >
          {t("nav.app")}
        </Link>
      )}
      {surface !== "partner" && canPartner && (
        <Link
          to="/partner"
          className="text-primary underline-offset-4 hover:underline"
        >
          {t("nav.partner")}
        </Link>
      )}
      {surface !== "admin" && canAdmin && (
        <Link
          to="/admin"
          className="text-primary underline-offset-4 hover:underline"
        >
          {t("nav.admin")}
        </Link>
      )}

      <Button
        size="sm"
        variant="ghost"
        data-testid="sign-out"
        onClick={() => void signOut()}
      >
        {t("nav.signout")}
      </Button>
    </div>
  );
}
