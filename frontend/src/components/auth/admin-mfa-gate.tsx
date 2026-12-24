import { ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useTranslation } from "@/i18n";
import { authClient } from "@/lib/auth-client";
import { useAuth } from "@/providers/auth";

type Setup =
  | { mode: "loading" }
  | { mode: "verify"; factorId: string }
  | { mode: "enroll"; factorId: string; qr: string; secret: string }
  | { mode: "error"; message: string };

// Two-factor for admins (ADR-111). GoTrue TOTP: the first time, the admin scans a QR code with
// an authenticator app; afterwards they type the 6-digit code at each sign-in. Once verified the
// session is `aal2` and the API grants the admin roles.
export function AdminMfaGate() {
  const { t } = useTranslation();
  const { refreshRoles, signOut } = useAuth();
  const [setup, setSetup] = useState<Setup>({ mode: "loading" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error: listError } = await authClient.mfa.listFactors();
      if (cancelled) return;
      if (listError) {
        setSetup({ mode: "error", message: listError.message });
        return;
      }
      const verified = data.totp[0];
      if (verified) {
        setSetup({ mode: "verify", factorId: verified.id });
        return;
      }
      // Leftover unverified factors from an abandoned enrollment would block a new one.
      for (const f of data.all.filter((f) => f.status === "unverified")) {
        await authClient.mfa.unenroll({ factorId: f.id });
      }
      const enrolled = await authClient.mfa.enroll({
        factorType: "totp",
        friendlyName: `NewHere admin ${new Date().toISOString().slice(0, 10)}`,
      });
      if (cancelled) return;
      if (enrolled.error || !enrolled.data) {
        setSetup({
          mode: "error",
          message: enrolled.error?.message ?? "MFA",
        });
        return;
      }
      setSetup({
        mode: "enroll",
        factorId: enrolled.data.id,
        qr: enrolled.data.totp.qr_code,
        secret: enrolled.data.totp.secret,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function verify(code: string) {
    if (setup.mode !== "verify" && setup.mode !== "enroll") return;
    setBusy(true);
    setError(null);
    const { error: verifyError } = await authClient.mfa.challengeAndVerify({
      factorId: setup.factorId,
      code,
    });
    if (verifyError) {
      setError(t("admin.mfa.wrongCode"));
      setBusy(false);
      return;
    }
    await refreshRoles(); // new aal2 token → the API now grants the admin roles
    setBusy(false);
  }

  return (
    <main className="mx-auto max-w-md space-y-4 p-6" data-testid="admin-mfa">
      <div className="flex items-center gap-2">
        <ShieldCheck className="size-6 text-primary" />
        <h1 className="font-serif text-2xl">{t("admin.mfa.title")}</h1>
      </div>
      {setup.mode === "loading" && <Skeleton className="h-40 w-full" />}
      {setup.mode === "error" && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {setup.message}
        </p>
      )}
      {setup.mode === "enroll" && (
        <div className="space-y-2 text-sm">
          <p>{t("admin.mfa.enrollIntro")}</p>
          <img
            src={setup.qr}
            alt={t("admin.mfa.qrAlt")}
            className="mx-auto size-48 rounded-md bg-white p-2"
          />
          <p className="text-xs text-muted-foreground">
            {t("admin.mfa.secret")}{" "}
            <span className="break-all font-mono">{setup.secret}</span>
          </p>
        </div>
      )}
      {setup.mode === "verify" && (
        <p className="text-sm">{t("admin.mfa.verifyIntro")}</p>
      )}
      {(setup.mode === "enroll" || setup.mode === "verify") && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            const code = String(
              new FormData(e.currentTarget).get("code") ?? "",
            ).replace(/\s/g, "");
            void verify(code);
          }}
        >
          <Label htmlFor="mfa-code">{t("admin.mfa.code")}</Label>
          <Input
            id="mfa-code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,7}"
            required
            autoFocus
          />
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => void signOut()}
            >
              {t("admin.mfa.signOut")}
            </Button>
            <Button type="submit" disabled={busy}>
              {t("admin.mfa.submit")}
            </Button>
          </div>
        </form>
      )}
    </main>
  );
}
