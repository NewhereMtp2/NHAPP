import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import { googleMapsUrl } from "@/lib/maps";
import {
  type ScrapedEvent,
  useAdminScrapedEvents,
  useReviewScrapedEvent,
} from "@/lib/queries";
import { useCategoryLabel } from "@/lib/use-category-label";
import { useFormat } from "@/lib/use-format";
import { useVocabulary } from "@/lib/use-vocabulary";

// Moderation queue for scraped/ingested events (ADR-036): inspect the extracted detail, approve
// or reject candidates.
export default function AdminScrapingRoute() {
  const { t } = useTranslation();
  const f = useFormat();
  const vocab = useVocabulary();
  const categoryLabel = useCategoryLabel();
  const [showPast, setShowPast] = useState(false);
  const queue = useAdminScrapedEvents();
  const review = useReviewScrapedEvent();
  const [detail, setDetail] = useState<ScrapedEvent | null>(null);
  const busy = review.isPending;
  const error = (queue.error as unknown) ?? review.error ?? null;
  const all = queue.data ?? [];
  // Approving a candidate whose date has already passed publishes a dead event; hidden by
  // default, with the count said out loud rather than silently dropped (client audit 2026-08-17).
  const isPast = (row: ScrapedEvent) => {
    const start = row.extracted?.start_at;
    return Boolean(start) && new Date(start as string).getTime() < Date.now();
  };
  const pastCount = all.filter(isPast).length;
  const rows = showPast ? all : all.filter((r) => !isPast(r));

  function act(id: string, action: "approve" | "reject") {
    review.mutate({ id, action });
    setDetail(null);
  }

  return (
    <section className="space-y-3">
      <h1 className="font-serif text-3xl">{t("admin.ingest.queueTitle")}</h1>
      {pastCount > 0 && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {t("admin.ingest.pastHidden", { count: pastCount })}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setShowPast((v) => !v)}
          >
            {showPast ? t("admin.ingest.hideRaw") : t("admin.ingest.showPast")}
          </Button>
        </p>
      )}
      {error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(error)}
        </p>
      )}

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("admin.ingest.queueEmpty")}
        </p>
      ) : (
        <div className="space-y-2">
          {rows.map((s) => (
            <Card
              key={s.id}
              className="flex items-center justify-between gap-3 p-3 shadow-sm"
            >
              <div className="min-w-0 space-y-1 text-sm">
                <div className="font-serif text-lg leading-tight">
                  {s.raw_title}
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                  {s.source_name && <span>{s.source_name}</span>}
                  {s.extracted?.start_at && (
                    <span
                      className={isPast(s) ? "text-destructive" : undefined}
                    >
                      {f.dateTime(s.extracted.start_at)}
                    </span>
                  )}
                  {s.created_at && (
                    <span>
                      {t("admin.ingest.importedOn", {
                        date: f.date(s.created_at),
                      })}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {s.duplicate_status !== "unique" && (
                    <Badge
                      variant="secondary"
                      className="font-sans font-normal"
                    >
                      {vocab.label("duplicateStatus", s.duplicate_status)}
                      {s.similarity_score != null
                        ? ` · ${t("admin.ingest.similarity", {
                            score: Math.round(s.similarity_score * 100),
                          })}`
                        : ""}
                    </Badge>
                  )}
                  {/* Naming the suspected duplicate: the queue used to assert "100%" and leave
                      the moderator to find it by hand (client audit 2026-08-17). */}
                  {s.duplicate_of_slug && (
                    <a
                      href={`/admin/events/${s.duplicate_of_slug}`}
                      className="text-xs text-brand-ink underline underline-offset-4"
                    >
                      {t("admin.ingest.duplicateOf")} « {s.duplicate_of_title} »
                    </a>
                  )}
                  {(s.extracted?.category_slugs ?? []).map((c) => (
                    <Badge
                      key={c}
                      className="border-transparent bg-brand/15 text-brand-ink"
                    >
                      {categoryLabel(c)}
                    </Badge>
                  ))}
                  {(s.extracted?.category_slugs ?? []).length === 0 && (
                    <span className="text-xs text-muted-foreground">
                      {t("admin.ingest.noCategory")}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button size="sm" variant="ghost" onClick={() => setDetail(s)}>
                  {t("action.details")}
                </Button>
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => act(s.id, "approve")}
                >
                  {t("action.approve")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => act(s.id, "reject")}
                >
                  {t("action.reject")}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Button size="sm" variant="ghost" onClick={() => void queue.refetch()}>
        {t("checkin.reload")}
      </Button>

      <ScrapedDetailDialog
        row={detail}
        busy={busy}
        onClose={() => setDetail(null)}
        onApprove={(id) => act(id, "approve")}
        onReject={(id) => act(id, "reject")}
      />
    </section>
  );
}

function ScrapedDetailDialog({
  row,
  busy,
  onClose,
  onApprove,
  onReject,
}: {
  row: ScrapedEvent | null;
  busy: boolean;
  onClose: () => void;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const vocab = useVocabulary();
  const categoryLabel = useCategoryLabel();
  const e = row?.extracted;
  const [showRaw, setShowRaw] = useState(false);
  useEffect(() => setShowRaw(false), [row?.id]);
  return (
    <Dialog open={row !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        {row && e && (
          <>
            <DialogHeader>
              <DialogDescription className="font-mono text-[10px] uppercase tracking-widest">
                {t("admin.ingest.candidate")} ·{" "}
                {vocab.label("ingestStatus", row.review_status)}
                {row.duplicate_status !== "unique"
                  ? ` · ${vocab.label("duplicateStatus", row.duplicate_status)}`
                  : ""}
              </DialogDescription>
              <DialogTitle className="font-serif text-2xl">
                {e.title || row.raw_title}
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-3 text-sm">
              {e.image_url && (
                <img
                  src={e.image_url}
                  alt={e.title ?? row.raw_title}
                  className="max-h-48 w-full rounded-md object-cover"
                  loading="lazy"
                />
              )}
              {e.start_at && (
                <div className="font-mono text-xs uppercase tracking-wide text-muted-foreground">
                  {f.dateTimeLong(e.start_at)}
                </div>
              )}

              {(e.venue_name || e.address) && (
                <a
                  href={googleMapsUrl(e.address || e.venue_name || "")}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-brand-ink underline-offset-4 hover:underline"
                >
                  <span aria-hidden>📍</span>
                  {[e.venue_name, e.address].filter(Boolean).join(" — ")}
                </a>
              )}

              {(e.category_slugs ?? []).length > 0 && (
                <div className="space-y-1">
                  <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                    {t("admin.ingest.categories")}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(e.category_slugs ?? []).map((c) => (
                      <Badge
                        key={c}
                        className="border-transparent bg-brand/15 text-brand-ink"
                      >
                        {categoryLabel(c)}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {(e.tags ?? []).length > 0 && (
                <div className="space-y-1">
                  <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                    {t("admin.ingest.themes")}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(e.tags ?? []).map((tag) => (
                      <Badge key={tag} variant="outline">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {e.description && (
                <p className="whitespace-pre-line leading-relaxed text-foreground">
                  {e.description}
                </p>
              )}

              {row.source_url && (
                <a
                  href={row.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="block truncate text-xs text-muted-foreground underline underline-offset-4"
                >
                  {row.source_url}
                </a>
              )}

              {row.raw_content && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowRaw((v) => !v)}
                    className="text-xs text-brand-ink underline underline-offset-4"
                  >
                    {showRaw
                      ? t("admin.ingest.hideRaw")
                      : t("admin.ingest.showRaw")}
                  </button>
                  {showRaw && (
                    <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap rounded-md bg-secondary p-2 font-sans text-xs text-muted-foreground">
                      {row.raw_content}
                    </pre>
                  )}
                </div>
              )}
            </div>

            <DialogFooter>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => onReject(row.id)}
              >
                {t("action.reject")}
              </Button>
              <Button disabled={busy} onClick={() => onApprove(row.id)}>
                {t("action.approve")}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
