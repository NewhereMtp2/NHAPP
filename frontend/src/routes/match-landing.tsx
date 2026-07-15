import { Users } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { RELATIONSHIP_TYPES } from "@/lib/constants";
import { errorMessage } from "@/lib/errors";
import { useMatchAccess, useMatchAccessIntent } from "@/lib/queries";

// Anonymous magic-link matching landing (ADR-024/049). The token from the post-event email is the
// only credential — no account, no subscription gate. Lists co-attendees and lets the visitor
// express a typed match intent (a reciprocal one becomes a match server-side).
export default function MatchLanding() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const access = useMatchAccess(token);
  const intent = useMatchAccessIntent(token);
  const [msg, setMsg] = useState<string | null>(null);

  const error =
    (!token && "Lien invalide (token manquant).") ||
    (access.error && errorMessage(access.error)) ||
    (intent.error && errorMessage(intent.error)) ||
    null;

  function express(participantId: string, name: string, type: string) {
    setMsg(null);
    intent.mutate(
      { to_participant_id: participantId, relationship_type: type },
      {
        onSuccess: (res) =>
          setMsg(
            res.matched
              ? `C'est réciproque avec ${name} ! 🎉`
              : `Intérêt envoyé à ${name}.`,
          ),
      },
    );
  }

  const data = access.data;

  return (
    <main className="mx-auto max-w-md space-y-5 p-6">
      <header className="space-y-1 border-b pb-3">
        <h1 className="text-xl font-bold">Rencontres NewHere</h1>
        {data && (
          <p className="text-sm text-muted-foreground">
            Bonjour {data.display_name} — voici les autres participants ouverts
            aux rencontres.
          </p>
        )}
      </header>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {msg && <p className="rounded-md bg-secondary p-2 text-sm">{msg}</p>}

      {data && data.participants.length === 0 && (
        <EmptyState
          icon={Users}
          title="Personne pour le moment"
          description="Aucun autre participant n'est ouvert aux rencontres pour cet événement. Reviens un peu plus tard."
        />
      )}

      {data?.participants.map((p) => (
        <div
          key={p.participant_id}
          className="space-y-2 rounded-md border p-3 text-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium">{p.display_name}</span>
            {p.matched && (
              <span className="text-xs font-medium text-success">
                Connecté ✓
              </span>
            )}
          </div>
          {/* The chosen type comes from the server, so it survives a page reload — the emailed
              link is meant to be reopened, and the choice stays changeable. */}
          <div className="flex flex-wrap gap-2">
            {RELATIONSHIP_TYPES.map((t) => (
              <Button
                key={t.value}
                size="sm"
                variant={p.my_intent === t.value ? "default" : "outline"}
                aria-pressed={p.my_intent === t.value}
                disabled={intent.isPending}
                onClick={() =>
                  express(p.participant_id, p.display_name, t.value)
                }
              >
                {t.label}
              </Button>
            ))}
          </div>
        </div>
      ))}
    </main>
  );
}
