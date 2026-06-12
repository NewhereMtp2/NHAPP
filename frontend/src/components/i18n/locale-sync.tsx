import * as React from "react";

import { isLocale, useTranslation } from "@/i18n";
import { useMe } from "@/lib/queries";
import { useAuth } from "@/providers/auth";

// users.locale drives the UI for a signed-in user (ADR-022). We only read /me once
// authenticated, so guests never trigger a 401. Renders nothing.
export function LocaleSync() {
  const { setLocale } = useTranslation();
  const { roles, loading } = useAuth();
  const authed = !loading && !roles.includes("anonymous");
  const me = useMe({ enabled: authed });
  const locale = me.data?.locale;

  React.useEffect(() => {
    if (locale && isLocale(locale)) setLocale(locale);
  }, [locale, setLocale]);

  return null;
}
