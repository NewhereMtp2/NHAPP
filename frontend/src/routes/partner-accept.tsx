import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";

import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/providers/auth";

interface InvitationInfo {
  partner_name: string;
  email: string | null;
  role: string;
  status: string;
  expired: boolean;
}

// The invitation link IS the entry point for a new partner: it shows a registration form, and
// the token is consumed to grant the partner role (no subscription needed). An already-logged-in
// visitor just confirms acceptance.
export default function PartnerAccept() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const { roles, loading, signUp, refreshRoles } = useAuth();
  const navigate = useNavigate();
  const [info, setInfo] = useState<InvitationInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [existingAccount, setExistingAccount] = useState(false);

  const isAnon = roles.every((r) => r === "anonymous");
  const loginHref = `/login?next=${encodeURIComponent(`/partner/accept?token=${token}`)}`;

  useEffect(() => {
    if (!token) return;
    apiFetch<InvitationInfo>(`/partner/invitations/${token}`)
      .then(setInfo)
      .catch((e) => setError(e instanceof Error ? e.message : "Invitation introuvable"));
  }, [token]);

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

      {!token && <p className="text-sm text-destructive">Lien invalide (token manquant).</p>}

      {info && (
        <p className="text-sm text-muted-foreground">
          Créez votre compte pour gérer{" "}
          <span className="font-medium text-foreground">{info.partner_name}</span> sur NewHere.
        </p>
      )}

      {unusable && (
        <p className="text-sm text-destructive">
          {info?.expired ? "Cette invitation a expiré." : "Cette invitation a déjà été utilisée."}
        </p>
      )}

      {/* Logged-in visitor: just confirm. */}
      {token && !unusable && !loading && !isAnon && (
        <Button onClick={() => void acceptLoggedIn()} disabled={busy}>
          Accepter l'invitation
        </Button>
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
            <Link to={loginHref} className="text-primary underline-offset-4 hover:underline">
              Se connecter
            </Link>
          </p>
        </>
      )}

      {error && (
        <p className="text-sm text-destructive">
          {error}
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
