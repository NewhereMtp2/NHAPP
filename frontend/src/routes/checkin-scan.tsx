import { ArrowLeft } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router";

import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import { useSelfCheckin } from "@/lib/queries";
import { useAuth } from "@/providers/auth";

// Attendee self check-in: opened by scanning the occurrence QR (carries occ + code). Requires
// a logged-in account registered to that occurrence; POSTs the check-in automatically.
export default function CheckinScan() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const occ = params.get("occ") ?? "";
  const code = params.get("code") ?? "";
  const { roles, loading } = useAuth();
  const isAnon = roles.every((r) => r === "anonymous");
  const checkin = useSelfCheckin();
  const done = useRef(false);

  const loginHref = `/login?next=${encodeURIComponent(`/checkin?occ=${occ}&code=${code}`)}`;

  useEffect(() => {
    if (loading || isAnon || !occ || !code || done.current) return;
    done.current = true;
    checkin.mutate({ occurrenceId: occ, code });
  }, [loading, isAnon, occ, code, checkin]);

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="font-serif text-3xl">{t("checkin.title")}</h1>
      {!occ || !code ? (
        <p className="text-sm text-destructive">
          {t("checkin.scan.invalidLink")}
        </p>
      ) : !loading && isAnon ? (
        <p className="text-sm">
          {t("checkin.scan.signIn")}{" "}
          <Link
            to={loginHref}
            className="text-primary underline-offset-4 hover:underline"
          >
            {t("auth.login.submit")}
          </Link>
        </p>
      ) : checkin.isSuccess ? (
        <p className="text-sm font-medium text-primary">
          {t("checkin.scan.done")}
        </p>
      ) : checkin.isError ? (
        <p className="text-sm text-destructive">
          {errorMessage(checkin.error)}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          {t("checkin.scan.working")}
        </p>
      )}
      {!isAnon && (
        <Button asChild variant="outline" size="sm">
          <Link to="/app">
            <ArrowLeft className="mr-1.5 size-4" /> {t("partner.backToApp")}
          </Link>
        </Button>
      )}
    </main>
  );
}
