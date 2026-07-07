import { useCallback, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";

import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { useInvitation, useMe } from "@/lib/queries";
import { useAuth } from "@/providers/auth";

// The invitation link IS the entry point for a new partner: it shows a registration form, and
// the token is consumed to grant the partner role (no subscription needed). An already-logged-in
// visitor just confirms acceptance.
export default function PartnerAccept() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const { roles, loading, signUp, signOut, refreshRoles } = useAuth();
  const navigate = useNavigate();
  const invitation = useInvitation(token);
  const info = invitation.data ?? null;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [existingAccount, setExistingAccount] = useState(false);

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
    await apiFetch("/auth/sync", { method: "POST" });
    await apiFetch("/partner/invitations/accept", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
    await refreshRoles();
    navigate("/partner");
  }, [token, refreshRoles, navigate]);

  async function registerAndAccept(form: HTMLFormElement) {
    const data = new FormData(form);
    setBusy(true);
    setError(null);
    setExistingAccount(false);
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
      setError(e instanceof Error ? e.message : "Erreur");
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
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  const unusable = info && (info.status !== "pending" || info.expired);

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">Invitation partenaire</h1>

      {!token && (
        <p className="text-sm text-destructive">
          Lien invalide (token manquant).
        </p>
      )}

      {info && (
        <p className="text-sm text-muted-foreground">
          Créez votre compte pour gérer{" "}
          <span className="font-medium text-foreground">
            {info.partner_name}
          </span>{" "}
          sur NewHere.
        </p>
      )}

      {unusable && (
        <p className="text-sm text-destructive">
          {info?.expired
            ? "Cette invitation a expiré."
            : "Cette invitation a déjà été utilisée."}
        </p>
      )}

      {/* Logged-in visitor whose email matches: just confirm. */}
      {token && !unusable && !loading && !isAnon && !emailMismatch && (
        <Button onClick={() => void acceptLoggedIn()} disabled={busy}>
          Accepter l'invitation
        </Button>
      )}

      {/* Logged-in as the wrong account: sign out and use the invited address. */}
      {token && !unusable && !loading && emailMismatch && (
        <div className="space-y-3 text-sm">
          <p className="text-destructive">
            Vous êtes connecté avec{" "}
            <span className="font-medium">{me.data?.email}</span>, mais cette
            invitation est destinée à{" "}
            <span className="font-medium">{info?.email}</span>.
          </p>
          <p className="text-muted-foreground">
            Déconnectez-vous, puis créez le compte avec l'adresse invitée pour
            accepter.
          </p>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void signOut()}
          >
            Se déconnecter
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
            <input
              name="email"
              type="email"
              placeholder="Email"
              required
              defaultValue={info?.email ?? ""}
              readOnly={Boolean(info?.email)}
              className="w-full rounded-md border p-2 read-only:bg-muted"
            />
            <input
              name="password"
              type="password"
              placeholder="Mot de passe (min. 6 caractères)"
              minLength={6}
              required
              className="w-full rounded-md border p-2"
            />
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "…" : "Créer mon compte & rejoindre"}
            </Button>
          </form>
          <p className="text-xs text-muted-foreground">
            Déjà un compte ?{" "}
            <Link
              to={loginHref}
              className="text-primary underline-offset-4 hover:underline"
            >
              Se connecter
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
                se connecter
              </Link>
            </>
          )}
        </p>
      )}
    </main>
  );
}
