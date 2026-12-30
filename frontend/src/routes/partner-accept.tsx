import { useCallback, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";

import { AuthLayout } from "@/components/auth/auth-layout";
import { ConsentFields } from "@/components/auth/passwordless";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTranslation } from "@/i18n";
import { apiFetch } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { useInvitation, useMe } from "@/lib/queries";
import { PASSWORD_MIN_LENGTH, missingPasswordRules } from "@/lib/password";
import { rememberConsent } from "@/lib/signup-consent";
import { useAuth } from "@/providers/auth";

// The invitation link IS the entry point for a new partner: it shows a registration form, and
// the token is consumed to grant the partner role (no subscription needed). An already-logged-in
// visitor just confirms acceptance.
export default function PartnerAccept() {
  const { t, locale } = useTranslation();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const { roles, loading, signUp, signOut, refreshRoles } = useAuth();
  const navigate = useNavigate();
  const invitation = useInvitation(token);
  const info = invitation.data ?? null;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [existingAccount, setExistingAccount] = useState(false);
  const [consent, setConsent] = useState({ adult: false, terms: false });

  const isAnon = roles.every((r) => r === "anonymous");
  const me = useMe({ enabled: !isAnon });
  // A logged-in visitor can only accept if their session email matches the invite (the backend
  // enforces this too, ADR — invite_email_mismatch). Otherwise offer to sign out and use the
  // invited address, instead of a doomed "Accepter" button.
  const emailMismatch = Boolean(
    !isAnon &&
    info?.email &&
    me.data?.email &&
    info.email.toLowerCase() !== me.data.email.toLowerCase(),
  );
  const loginHref = `/login?next=${encodeURIComponent(`/partner/accept?token=${token}`)}`;
  const loadError = invitation.error ? errorMessage(invitation.error) : null;

  // Consume the token: provision the local user (if needed) then accept → partner role.
  const acceptToken = useCallback(async () => {
    // Provision with the consent parked at submit (ADR-092) — or, when already signed in, no-op.
    await refreshRoles();
    await apiFetch("/partner/invitations/accept", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
    await refreshRoles();
    navigate("/partner");
  }, [token, refreshRoles, navigate]);

  async function registerAndAccept(form: HTMLFormElement) {
    const data = new FormData(form);
    const missing = missingPasswordRules(String(data.get("password")));
    if (missing.length) {
      setError(
        t("auth.password.missing", {
          list: missing.map((k) => t(k)).join(", "),
        }),
      );
      return;
    }
    setBusy(true);
    setError(null);
    setExistingAccount(false);
    rememberConsent({ adult_confirmed: true, terms_accepted: true, locale });
    const { error: signErr } = await signUp(
      String(data.get("email")),
      String(data.get("password")),
    );
    if (signErr) {
      setBusy(false);
      if (/registered|exist/i.test(signErr)) setExistingAccount(true);
      setError(signErr);
      return;
    }
    try {
      await acceptToken();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("state.error"));
    } finally {
      setBusy(false);
    }
  }

  async function acceptLoggedIn() {
    setBusy(true);
    setError(null);
    try {
      await acceptToken();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("state.error"));
    } finally {
      setBusy(false);
    }
  }

  const unusable = info && (info.status !== "pending" || info.expired);

  return (
    <AuthLayout title={t("partner.invite.title")}>
      {!token && (
        <p className="text-sm text-destructive">
          {t("partner.invite.missingToken")}
        </p>
      )}

      {info && (
        <p className="text-sm text-muted-foreground">
          {t("partner.invite.intro", { name: info.partner_name })}
        </p>
      )}

      {unusable && (
        <p className="text-sm text-destructive">
          {info?.expired ? t("error.invite_expired") : t("partner.invite.used")}
        </p>
      )}

      {/* Logged-in visitor whose email matches: just confirm. */}
      {token && !unusable && !loading && !isAnon && !emailMismatch && (
        <Button onClick={() => void acceptLoggedIn()} disabled={busy}>
          {t("partner.invite.accept")}
        </Button>
      )}

      {/* Logged-in as the wrong account: sign out and use the invited address. */}
      {token && !unusable && !loading && emailMismatch && (
        <div className="space-y-3 text-sm">
          <p className="text-destructive">
            {t("partner.invite.mismatch", {
              current: me.data?.email ?? "",
              invited: info?.email ?? "",
            })}
          </p>
          <p className="text-muted-foreground">
            {t("partner.invite.mismatchHint")}
          </p>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void signOut()}
          >
            {t("nav.signout")}
          </Button>
        </div>
      )}

      {/* Anonymous visitor: registration form (the link's main purpose). */}
      {token && !unusable && !loading && isAnon && (
        <>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void registerAndAccept(e.currentTarget);
            }}
          >
            <Input
              name="email"
              type="email"
              placeholder={t("field.email")}
              aria-label={t("field.email")}
              required
              defaultValue={info?.email ?? ""}
              readOnly={Boolean(info?.email)}
              className="read-only:bg-muted"
            />
            <Input
              name="password"
              type="password"
              placeholder={t("auth.register.passwordPlaceholder")}
              aria-label={t("field.password")}
              minLength={PASSWORD_MIN_LENGTH}
              required
            />
            <p className="text-xs text-muted-foreground">
              {t("auth.password.rule")}
            </p>
            <ConsentFields
              adult={consent.adult}
              terms={consent.terms}
              onChange={setConsent}
            />
            <Button
              type="submit"
              disabled={busy || !(consent.adult && consent.terms)}
              className="w-full"
            >
              {busy ? "…" : t("partner.invite.submit")}
            </Button>
          </form>
          <p className="text-xs text-muted-foreground">
            {t("auth.register.haveAccount")}{" "}
            <Link
              to={loginHref}
              className="text-primary underline-offset-4 hover:underline"
            >
              {t("auth.register.signIn")}
            </Link>
          </p>
        </>
      )}

      {(error ?? loadError) && (
        <p className="text-sm text-destructive">
          {error ?? loadError}
          {existingAccount && (
            <>
              {" — "}
              <Link to={loginHref} className="underline">
                {t("auth.register.signIn")}
              </Link>
            </>
          )}
        </p>
      )}
    </AuthLayout>
  );
}
