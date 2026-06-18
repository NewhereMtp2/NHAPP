import { Sparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { errorMessage } from "@/lib/errors";
import {
  type UserRecommendations,
  useComputeRecommendations,
  useSendRecommendations,
} from "@/lib/queries";

// Back-office recommendation curation (ADR-067): compute affinity matches per member (scored),
// pick the user×event pairs to push, then send (email now; WhatsApp later). Anti-spam skips
// re-sends server-side.
export default function AdminRecommendationsRoute() {
  const compute = useComputeRecommendations();
  const send = useSendRecommendations();
  const rows: UserRecommendations[] = compute.data ?? [];
  // Selected pairs keyed "userId:eventId".
  const [selected, setSelected] = useState<Set<string>>(new Set());

  function toggle(userId: string, eventId: string) {
    const key = `${userId}:${eventId}`;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function runCompute() {
    setSelected(new Set());
    compute.mutate(5, {
      onError: (err) => toast.error(errorMessage(err)),
    });
  }

  function sendSelected() {
    const pairs = [...selected].map((k) => {
      const [user_id, event_id] = k.split(":");
      return { user_id, event_id };
    });
    send.mutate(pairs, {
      onSuccess: (res) => {
        const skippedCount = res.skipped?.length ?? 0;
        const skipped = skippedCount
          ? ` (${skippedCount} ignoré·es — déjà envoyé)`
          : "";
        toast.success(`${res.sent} recommandation(s) envoyée(s)${skipped}`);
        setSelected(new Set());
      },
      onError: (err) => toast.error(errorMessage(err)),
    });
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-3xl">Recommandations</h1>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={compute.isPending}
            onClick={runCompute}
          >
            {compute.isPending ? "Calcul…" : "Calculer les matchs"}
          </Button>
          <Button
            size="sm"
            disabled={selected.size === 0 || send.isPending}
            onClick={sendSelected}
          >
            {send.isPending
              ? "Envoi…"
              : `Envoyer la sélection (${selected.size})`}
          </Button>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Events matchés par affinité (profil : catégories + intérêts), classés par score. Sélectionne
        les paires membre×event à pousser par email. Les envois récents sont ignorés (anti-spam).
      </p>

      {compute.data && rows.length === 0 && (
        <EmptyState
          icon={Sparkles}
          title="Aucun match"
          description="Aucun membre avec des affinités, ou les événements ne sont pas indexés."
        />
      )}

      <div className="space-y-3">
        {rows.map((r) => (
          <Card key={r.user_id} className="space-y-2 p-3 shadow-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className="font-serif text-lg leading-tight">
                {r.display_name}
              </span>
              <span className="font-mono text-xs text-muted-foreground">
                {r.email}
              </span>
            </div>
            {((r.categories ?? []).length > 0 ||
              (r.interests ?? []).length > 0) && (
              <div className="flex flex-wrap gap-1.5">
                {(r.categories ?? []).map((c) => (
                  <Badge
                    key={`c-${c}`}
                    className="border-transparent bg-brand/15 text-brand-ink"
                  >
                    {c}
                  </Badge>
                ))}
                {(r.interests ?? []).map((i) => (
                  <Badge key={`i-${i}`} variant="outline">
                    {i}
                  </Badge>
                ))}
              </div>
            )}
            <ul className="space-y-1.5">
              {(r.items ?? []).map((it) => {
                const key = `${r.user_id}:${it.event_id}`;
                return (
                  <li
                    key={it.event_id}
                    className="flex items-center gap-3 rounded-md bg-secondary/40 p-2 text-sm"
                  >
                    <Checkbox
                      className="shrink-0"
                      checked={selected.has(key)}
                      disabled={it.already_sent}
                      onCheckedChange={() => toggle(r.user_id, it.event_id)}
                      aria-label={`Sélectionner ${it.title}`}
                    />
                    <ScoreBadge score={it.score} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{it.title}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {it.next_start_at
                          ? new Date(it.next_start_at).toLocaleDateString()
                          : "date à venir"}{" "}
                        · {it.reason}
                      </div>
                    </div>
                    {it.already_sent && (
                      <Badge variant="secondary" className="shrink-0 font-normal">
                        déjà envoyé
                      </Badge>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        ))}
      </div>
    </section>
  );
}

// Affinity score as a percentage with a color cue (Boulevard tokens).
function ScoreBadge({ score }: { score: number }) {
  const pct = Math.round(score * 100);
  const tone =
    pct >= 75
      ? "bg-success/15 text-success"
      : pct >= 50
        ? "bg-brand/15 text-brand-ink"
        : "bg-secondary text-muted-foreground";
  return (
    <span
      className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-xs ${tone}`}
      title="Score d'affinité"
    >
      {pct}%
    </span>
  );
}
