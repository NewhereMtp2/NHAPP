import { useTranslation } from "@/i18n";
import type { Role } from "@/providers/auth";
import { useAuth } from "@/providers/auth";

// Client-side UX gate only. It hides surfaces the current role can't use; real
// authorization is deny-by-default in FastAPI (ADR-014). Never trust this for security.
export function RoleGate({
  allow,
  children,
}: {
  allow: Role[];
  children: React.ReactNode;
}) {
  const { roles, loading } = useAuth();
  const { t } = useTranslation();
  // Don't flash the "access restricted" screen before the session has resolved.
  if (loading) {
    return <main className="min-h-screen" aria-busy="true" />;
  }
  const permitted = roles.some((r) => allow.includes(r));
  if (!permitted) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-2 p-6 text-center">
        <h1 className="text-xl font-semibold">{t("gate.title")}</h1>
        <p className="text-muted-foreground">{t("gate.detail")}</p>
      </main>
    );
  }
  return <>{children}</>;
}
