import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";

import { apiFetch } from "@/lib/api";
import { useAuth } from "@/providers/auth";

// Attendee self check-in: opened by scanning the occurrence QR (carries occ + code). Requires
// a logged-in account registered to that occurrence; POSTs the check-in automatically.
export default function CheckinScan() {
  const [params] = useSearchParams();
  const occ = params.get("occ") ?? "";
  const code = params.get("code") ?? "";
  const { roles, loading } = useAuth();
  const isAnon = roles.every((r) => r === "anonymous");
  const [status, setStatus] = useState<"idle" | "ok" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const done = useRef(false);

  const loginHref = `/login?next=${encodeURIComponent(`/checkin?occ=${occ}&code=${code}`)}`;

  useEffect(() => {
    if (loading || isAnon || !occ || !code || done.current) return;
    done.current = true;
    apiFetch(`/occurrences/${occ}/check-in`, {
      method: "POST",
      body: JSON.stringify({ checkin_code: code }),
    })
      .then(() => {
        setStatus("ok");
        setMessage("Check-in confirmé. Bon événement !");
      })
      .catch((e) => {
        setStatus("error");
        setMessage(e instanceof Error ? e.message : "Échec du check-in");
      });
  }, [loading, isAnon, occ, code]);

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold">Check-in</h1>
      {!occ || !code ? (
        <p className="text-sm text-destructive">Lien de check-in invalide.</p>
      ) : !loading && isAnon ? (
        <p className="text-sm">
          Connecte-toi pour valider ta présence.{" "}
          <Link to={loginHref} className="text-primary underline-offset-4 hover:underline">
            Se connecter
          </Link>
        </p>
      ) : status === "idle" ? (
        <p className="text-sm text-muted-foreground">Validation…</p>
      ) : (
        <p
          className={
            status === "ok" ? "text-sm font-medium text-primary" : "text-sm text-destructive"
          }
        >
          {message}
        </p>
      )}
    </main>
  );
}
