import { useState } from "react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PersonLink } from "@/components/ui/person-link";
import { UserAvatar } from "@/components/ui/user-avatar";
import { useTranslation } from "@/i18n";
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
  const { t } = useTranslation();
  const [open, setOpen] = useState(defaultOpen);
  const participants = useParticipants(occurrenceId, open);
  const intent = useMatchIntent(occurrenceId);
  const block = useBlockParticipant(occurrenceId);

  if (!open) {
    return (
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        {t("nav.app.connections")}
      </Button>
    );
  }

  const gated =
    participants.error instanceof ApiError &&
    participants.error.problem.status === 403;

  return (
    <div className="space-y-2 rounded-md bg-secondary/40 p-2">
      <p className="text-xs text-muted-foreground">{t("match.panel.hint")}</p>
      {gated ? (
        <p className="text-xs text-muted-foreground">
          {t("error.not_a_participant")}
        </p>
      ) : (participants.data ?? []).length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {t("match.panel.empty")}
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
                  {t("match.matched")} ✓
                </span>
              )}
              {/* Already matched on a previous event → no re-match, just a note. */}
              {p.already_matched ? (
                <span className="text-xs font-medium text-muted-foreground">
                  {t("match.alreadyMet")}
                </span>
              ) : (
                <div className="flex gap-1">
                  {RELATIONSHIP_TYPES.map((rt) => (
                    <Button
                      key={rt.value}
                      size="sm"
                      variant={p.my_intent === rt.value ? "default" : "outline"}
                      aria-pressed={p.my_intent === rt.value}
                      disabled={intent.isPending}
                      onClick={() =>
                        intent.mutate({
                          to_participant_id: p.participant_id,
                          relationship_type: rt.value,
                        })
                      }
                    >
                      {t(rt.labelKey)}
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
                    title={t("moderation.block")}
                  >
                    {t("moderation.block")}
                  </Button>
                }
                title={t("moderation.block.title", { name: p.display_name })}
                description={t("moderation.block.detail")}
                confirmLabel={t("moderation.block")}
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
