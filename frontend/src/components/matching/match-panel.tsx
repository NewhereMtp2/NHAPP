import { useState } from "react";

import { Button } from "@/components/ui/button";
import { PersonLink } from "@/components/ui/person-link";
import { UserAvatar } from "@/components/ui/user-avatar";
import { ApiError } from "@/lib/api";
import { RELATIONSHIP_TYPES } from "@/lib/constants";
import {
  useBlockParticipant,
  useMatchIntent,
  useParticipants,
} from "@/lib/queries";

// Post-event matching panel under an attended registration: lists the other matchable
// participants and lets the member express a typed intent. Opt-out (403) shows a hint.
export function MatchPanel({
  occurrenceId,
  defaultOpen = false,
}: {
  occurrenceId: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const participants = useParticipants(occurrenceId, open);
  const intent = useMatchIntent(occurrenceId);
  const block = useBlockParticipant(occurrenceId);
  // Per-participant outcome: "sent" (intent recorded) or "matched" (reciprocal).
  const [outcome, setOutcome] = useState<Record<string, "sent" | "matched">>(
    {},
  );

  function express(participantId: string, relationshipType: string) {
    intent.mutate(
      { to_participant_id: participantId, relationship_type: relationshipType },
      {
        onSuccess: (res) =>
          setOutcome((prev) => ({
            ...prev,
            [participantId]: res.matched ? "matched" : "sent",
          })),
      },
    );
  }

  if (!open) {
    return (
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Rencontres
      </Button>
    );
  }

  const gated =
    participants.error instanceof ApiError &&
    participants.error.problem.status === 403;

  return (
    <div className="space-y-2 rounded-md bg-secondary/40 p-2">
      {gated ? (
        <p className="text-xs text-muted-foreground">
          Active le matching à l'inscription pour voir les autres participants.
        </p>
      ) : (participants.data ?? []).length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Aucun autre participant pour le moment.
        </p>
      ) : (
        (participants.data ?? []).map((p) => (
          <div
            key={p.participant_id}
            className="flex items-center justify-between gap-2 text-sm"
          >
            <span className="flex min-w-0 items-center gap-2 font-medium">
              <UserAvatar
                name={p.display_name}
                src={p.avatar_url}
                className="size-8"
              />
              <PersonLink
                userId={p.user_id}
                name={p.display_name}
                className="truncate"
              />
            </span>
            <div className="flex items-center gap-2">
              {outcome[p.participant_id] === "matched" ? (
                <span className="text-xs font-medium text-success">
                  Connecté ✓
                </span>
              ) : outcome[p.participant_id] === "sent" ? (
                <span className="text-xs font-medium text-brand-ink">
                  Fait ✓
                </span>
              ) : (
                <div className="flex gap-1">
                  {RELATIONSHIP_TYPES.map((t) => (
                    <Button
                      key={t.value}
                      size="sm"
                      variant="outline"
                      disabled={intent.isPending}
                      onClick={() => express(p.participant_id, t.value)}
                    >
                      {t.label}
                    </Button>
                  ))}
                </div>
              )}
              <Button
                size="sm"
                variant="ghost"
                disabled={block.isPending}
                title="Bloquer"
                onClick={() => block.mutate(p.participant_id)}
              >
                Bloquer
              </Button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
