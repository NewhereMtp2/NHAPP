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

// Accept a partner invitation (magic link). Requires a logged-in GoTrue session.
export default function PartnerAccept() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const { roles, loading, refreshRoles } = useAuth();
  const navigate = useNavigate();
  const [info, setInfo] = useState<InvitationInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isAnon = roles.every((r) => r === "anonymous");

  const loadInfo = useCallback(async () => {
    if (!token || isAnon) return;
    try {
      setInfo(await apiFetch<InvitationInfo>(`/partner/invitations/${token}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    }
  }, [token, isAnon]);

  useEffect(() => {
    void loadInfo();
  }, [loadInfo]);

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch("/partner/invitations/accept", {
        method: "POST",
        body: JSON.stringify({ token }),
      });
      await refreshRoles();
      navigate("/partner");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">Invitation partenaire</h1>
      {!token && <p className="text-sm text-destructive">Lien invalide (token manquant).</p>}

      {token && !loading && isAnon && (
        <p className="text-sm">
          Connecte-toi pour accepter cette invitation.{" "}
          <Link to="/login" className="text-primary underline-offset-4 hover:underline">
            Se connecter
          </Link>{" "}
          ·{" "}
          <Link to="/register" className="text-primary underline-offset-4 hover:underline">
            Créer un compte
          </Link>
        </p>
      )}

      {info && (
        <div className="space-y-3">
          <p className="text-sm">
            Tu es invité·e à gérer <span className="font-medium">{info.partner_name}</span> (rôle{" "}
            {info.role}).
          </p>
          {info.status !== "pending" ? (
            <p className="text-sm text-muted-foreground">Cette invitation a déjà été utilisée.</p>
          ) : info.expired ? (
            <p className="text-sm text-destructive">Cette invitation a expiré.</p>
          ) : (
            <Button onClick={() => void accept()} disabled={busy}>
              Accepter
            </Button>
          )}
        </div>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}
    </main>
  );
}
