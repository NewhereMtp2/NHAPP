import { Sparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  type UserRecommendations,
  useComputeRecommendations,
  useSendRecommendations,
} from "@/lib/queries";
import { useCategoryLabel } from "@/lib/use-category-label";
import { useFormat } from "@/lib/use-format";

// Back-office recommendation curation (ADR-067): compute affinity matches per member (scored),
// pick the user×event pairs to push, then send (email now; WhatsApp later). Anti-spam skips
// re-sends server-side.
export default function AdminRecommendationsRoute() {
  const { t } = useTranslation();
  const f = useFormat();
  const categoryLabel = useCategoryLabel();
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
      // The button used to go back to its idle state with no result and no message, leaving
      // nobody able to tell a failure from an empty result (client audit 2026-08-17).
      onSuccess: (res) =>
        toast.success(t("admin.reco.computed", { count: res.length })),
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
          ? t("admin.reco.skipped", { count: skippedCount })
          : "";
        toast.success(t("admin.reco.sentToast", { count: res.sent }) + skipped);
        setSelected(new Set());
      },
      onError: (err) => toast.error(errorMessage(err)),
    });
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-3xl">{t("admin.reco.title")}</h1>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={compute.isPending}
            onClick={runCompute}
          >
            {compute.isPending
              ? t("admin.reco.computing")
              : t("admin.reco.compute")}
          </Button>
          <Button
            size="sm"
            disabled={selected.size === 0 || send.isPending}
            onClick={sendSelected}
          >
            {send.isPending
              ? t("admin.reco.sending")
              : t("admin.reco.send", { count: selected.size })}
          </Button>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">{t("admin.reco.detail")}</p>

      {/* Two distinct empty states: nothing computed yet vs. computed and nothing to show. The
          screen used to be blank in both cases (client audit 2026-08-17). */}
      {!compute.data && !compute.isPending && (
        <EmptyState
          icon={Sparkles}
          title={t("admin.reco.readyTitle")}
          description={t("admin.reco.emptyBefore")}
        />
      )}
      {compute.data && rows.length === 0 && (
        <EmptyState
          icon={Sparkles}
          title={t("admin.reco.emptyTitle")}
          description={t("admin.reco.emptyAfter")}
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
                    {categoryLabel(c)}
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
                      aria-label={t("admin.reco.select", { title: it.title })}
                    />
                    <ScoreBadge score={it.score} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{it.title}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {it.next_start_at
                          ? f.dateTime(it.next_start_at)
                          : t("admin.reco.dateTbd")}{" "}
                        · {it.reason}
                      </div>
                    </div>
                    {it.already_sent && (
                      <Badge
                        variant="secondary"
                        className="shrink-0 font-normal"
                      >
                        {t("admin.reco.alreadySent")}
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
  const { t } = useTranslation();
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
      title={t("admin.reco.affinity")}
    >
      {pct}%
    </span>
  );
}
