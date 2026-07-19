import { useState } from "react";
import { Link, useNavigate } from "react-router";

import { Button } from "@/components/ui/button";
import { homeTarget } from "@/lib/nav";
import { useAuth } from "@/providers/auth";

// Sign up against self-hosted GoTrue (ADR-039). In dev GoTrue auto-confirms, so the user is
// logged in immediately; /auth/sync then provisions the local account.
export default function Register() {
  const { signUp, refreshRoles } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(form: HTMLFormElement) {
    setPending(true);
    setError(null);
    const data = new FormData(form);
    const { error } = await signUp(
      String(data.get("email")),
      String(data.get("password")),
    );
    if (error) {
      setPending(false);
      setError(error);
      return;
    }
    const roles = await refreshRoles();
    setPending(false);
    if (roles.every((r) => r === "anonymous")) {
      setError(
        "Compte créé sur GoTrue, mais l'API a refusé la session. Le backend est-il lancé sur :8000 ?",
      );
      return;
    }
    navigate(homeTarget(roles));
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-6">
      <img
        src="/logo-newhere.png"
        alt="NewHere"
        className="mx-auto h-11 w-auto"
      />
      <h1 className="text-2xl font-semibold">Créer un compte</h1>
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
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder="Mot de passe (min. 6 caractères)"
          minLength={6}
          required
          className="w-full rounded-md border p-2"
        />
        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "…" : "S'inscrire"}
        </Button>
      </form>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <p className="text-sm text-muted-foreground">
        Déjà inscrit ?{" "}
        <Link
          to="/login"
          className="text-primary underline-offset-4 hover:underline"
        >
          Se connecter
        </Link>
      </p>
    </main>
  );
}
