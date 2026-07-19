import { useState } from "react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/providers/auth";

// Request a password-reset email (GoTrue, ADR-039). The email links back to /reset-password.
export default function ForgotPassword() {
  const { requestPasswordReset } = useAuth();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(form: HTMLFormElement) {
    setPending(true);
    setError(null);
    const email = String(new FormData(form).get("email"));
    const { error } = await requestPasswordReset(email);
    setPending(false);
    if (error) {
      setError(error);
      return;
    }
    setSent(true);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-6">
      <img
        src="/logo-newhere.png"
        alt="NewHere"
        className="mx-auto h-11 w-auto"
      />
      <h1 className="text-2xl font-semibold">Mot de passe oublié</h1>
      {sent ? (
        <p className="text-sm text-muted-foreground">
          Si un compte existe pour cette adresse, un e-mail avec un lien de
          réinitialisation vient d'être envoyé. Pense à vérifier tes spams.
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Saisis ton adresse e-mail : on t'envoie un lien pour choisir un
            nouveau mot de passe.
          </p>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void onSubmit(e.currentTarget);
            }}
          >
            <input
              name="email"
              type="email"
              autoComplete="username"
              placeholder="Email"
              required
              className="w-full rounded-md border p-2"
            />
            <Button type="submit" disabled={pending} className="w-full">
              {pending ? "…" : "Envoyer le lien"}
            </Button>
          </form>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </>
      )}
      <p className="text-sm text-muted-foreground">
        <Link
          to="/login"
          className="text-primary underline-offset-4 hover:underline"
        >
          Retour à la connexion
        </Link>
      </p>
    </main>
  );
}
