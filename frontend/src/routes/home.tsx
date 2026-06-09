import { useEffect } from "react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n";
import { track } from "@/lib/analytics";

export default function Home() {
  const { t } = useTranslation();

  useEffect(() => {
    track("home_viewed");
  }, []);

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center gap-6 p-6 text-center">
      <h1 className="text-3xl font-bold tracking-tight">{t("app.name")}</h1>
      <p className="text-muted-foreground">{t("home.tagline")}</p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button asChild>
          <Link to="/app">{t("home.enter")}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/partner">{t("home.partner")}</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link to="/admin">{t("home.admin")}</Link>
        </Button>
      </div>
    </main>
  );
}
