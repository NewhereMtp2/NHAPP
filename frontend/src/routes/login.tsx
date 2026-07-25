import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";

import { Button } from "@/components/ui/button";
import { postLoginTarget } from "@/lib/nav";
import { useAuth } from "@/providers/auth";

// Email/password login against self-hosted GoTrue (ADR-039).
export default function Login() {
  const { signIn, refreshRoles } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(form: HTMLFormElement) {
    setPending(true);
    setError(null);
    const data = new FormData(form);
    const { error } = await signIn(
      String(data.get("email")),
      String(data.get("password")),
    );
    if (error) {
      setPending(false);
      setError(error);
      return;
    }
    // Provision + read authoritative roles, then route by audience.
    const roles = await refreshRoles();
    setPending(false);
    if (roles.every((r) => r === "anonymous")) {
      setError(
        "Connecté à GoTrue, mais l'API a refusé la session. Le backend est-il lancé sur :8000 ?",
      );
      return;
    }
    // `next` only wins when it is a real destination — a bare surface root is just where
    // RoleGate happened to bounce the visitor, and honouring it sent an admin to /app.
    navigate(postLoginTarget(next, roles));
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-6">
      <img
        src="/logo-newhere.png"
        alt="NewHere"
        className="mx-auto h-11 w-auto"
      />
      <h1 className="text-2xl font-semibold">Connexion</h1>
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
          autoComplete="current-password"
          placeholder="Mot de passe"
          required
          className="w-full rounded-md border p-2"
        />
        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "…" : "Se connecter"}
        </Button>
      </form>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <p className="text-sm">
        <Link
          to="/forgot-password"
          className="text-muted-foreground underline-offset-4 hover:underline"
        >
          Mot de passe oublié ?
        </Link>
      </p>
      <p className="text-sm text-muted-foreground">
        Pas de compte ?{" "}
        <Link
          to="/register"
          className="text-primary underline-offset-4 hover:underline"
        >
          Créer un compte
        </Link>
      </p>
    </main>
  );
}
