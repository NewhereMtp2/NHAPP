import { useState } from "react";
import { useNavigate } from "react-router";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/providers/auth";

// Minimal email/password login against self-hosted GoTrue (ADR-039).
export default function Login() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(form: HTMLFormElement) {
    setPending(true);
    setError(null);
    const data = new FormData(form);
    const { error } = await signIn(String(data.get("email")), String(data.get("password")));
    setPending(false);
    if (error) setError(error);
    else navigate("/app");
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-6">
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
          placeholder="Email"
          required
          className="w-full rounded-md border p-2"
        />
        <input
          name="password"
          type="password"
          placeholder="Mot de passe"
          required
          className="w-full rounded-md border p-2"
        />
        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "…" : "Se connecter"}
        </Button>
      </form>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </main>
  );
}
