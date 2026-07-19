import { useState } from "react";
import { Link, useNavigate } from "react-router";

import { Button } from "@/components/ui/button";
import { homeTarget } from "@/lib/nav";
import { useAuth } from "@/providers/auth";

// Landing for the password-reset email link. GoTrue verifies the recovery token and redirects
// here, establishing a temporary session (detected from the URL by the client). The user picks a
// new password; on success we route them into the app by role.
export default function ResetPassword() {
  const { updatePassword, refreshRoles, loading, roles } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const authed = !loading && !roles.every((r) => r === "anonymous");

  async function onSubmit(form: HTMLFormElement) {
    setPending(true);
    setError(null);
    const password = String(new FormData(form).get("password"));
    const { error } = await updatePassword(password);
    if (error) {
      setPending(false);
      setError(error);
      return;
    }
    const next = await refreshRoles();
    setPending(false);
    navigate(homeTarget(next));
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-6">
      <img
        src="/logo-newhere.png"
        alt="NewHere"
        className="mx-auto h-11 w-auto"
      />
      <h1 className="text-2xl font-semibold">Nouveau mot de passe</h1>
      {loading ? (
        <p className="text-sm text-muted-foreground">Vérification du lien…</p>
      ) : !authed ? (
        <>
          <p className="text-sm text-muted-foreground">
            Ce lien de réinitialisation est invalide ou a expiré. Demande-en un
            nouveau.
          </p>
          <p className="text-sm">
            <Link
              to="/forgot-password"
              className="text-primary underline-offset-4 hover:underline"
            >
              Renvoyer un lien
            </Link>
          </p>
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Choisis un nouveau mot de passe pour ton compte.
          </p>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void onSubmit(e.currentTarget);
            }}
          >
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              placeholder="Nouveau mot de passe (min. 6 caractères)"
              minLength={6}
              required
              className="w-full rounded-md border p-2"
            />
            <Button type="submit" disabled={pending} className="w-full">
              {pending ? "…" : "Mettre à jour"}
            </Button>
          </form>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </>
      )}
    </main>
  );
}
