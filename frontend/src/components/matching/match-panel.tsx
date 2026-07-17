import { useState } from "react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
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
//
// The expressed choice is server state (`my_intent`/`matched` on each participant), never local:
// an intent is a standing statement that outlives this component, and it stays changeable —
// picking another type overwrites the previous one.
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
              {p.matched && (
                <span className="text-xs font-medium text-success">
                  Connecté ✓
                </span>
              )}
              {/* Already matched on a previous event → no re-match, just a note. */}
              {p.already_matched ? (
                <span className="text-xs font-medium text-muted-foreground">
                  Match déjà fait
                </span>
              ) : (
                <div className="flex gap-1">
                  {RELATIONSHIP_TYPES.map((t) => (
                    <Button
                      key={t.value}
                      size="sm"
                      variant={p.my_intent === t.value ? "default" : "outline"}
                      aria-pressed={p.my_intent === t.value}
                      disabled={intent.isPending}
                      onClick={() =>
                        intent.mutate({
                          to_participant_id: p.participant_id,
                          relationship_type: t.value,
                        })
                      }
                    >
                      {t.label}
                    </Button>
                  ))}
                </div>
              )}
              <ConfirmDialog
                trigger={
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={block.isPending}
                    title="Bloquer"
                  >
                    Bloquer
                  </Button>
                }
                title={`Bloquer ${p.display_name} ?`}
                description="Cette personne n'apparaîtra plus dans tes rencontres et ne pourra plus te retrouver dans les siennes, sur cet événement comme sur les autres. Aucune notification ne lui est envoyée."
                confirmLabel="Bloquer"
                destructive
                onConfirm={() => block.mutate(p.participant_id)}
              />
            </div>
          </div>
        ))
      )}
    </div>
  );
}
