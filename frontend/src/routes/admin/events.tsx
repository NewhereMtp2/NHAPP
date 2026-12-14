import { CalendarPlus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

import {
  EventForm,
  type EventFormValues,
} from "@/components/events/event-form";
import { ModerationActions } from "@/components/admin/moderation-actions";
import { EventDangerActions } from "@/components/events/event-danger-actions";
import { EventImageManager } from "@/components/images/event-image-manager";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/ui/user-avatar";
import { useTranslation, type TranslationKey } from "@/i18n";
import { saveThenUploadImages } from "@/lib/cover-upload";
import { errorMessage } from "@/lib/errors";
import {
  useCategories,
  useCreateNewhereEvent,
  useEventDetail,
  useAdminEventsPage,
  useEventsPendingReview,
  useModerateEvent,
  useUpdateNewhereEvent,
  useUploadImage,
} from "@/lib/queries";
import { useFormat } from "@/lib/use-format";
import { useVocabulary } from "@/lib/use-vocabulary";

const PAGE_SIZE = 10;

// Admin events (ADR-048/064): paginated list + create/edit dialogs, filterable by provenance
// (all / NewHere hand-made / scraped / partner-owned) + a "pending review" queue tab (ADR-072).
type Tab = "" | "pending" | "internal" | "scraped" | "partner" | "archived";

const FILTERS: { value: Tab; labelKey: TranslationKey }[] = [
  { value: "", labelKey: "admin.events.tab.all" },
  { value: "pending", labelKey: "admin.events.tab.review" },
  { value: "internal", labelKey: "admin.events.tab.internal" },
  { value: "scraped", labelKey: "admin.events.tab.imported" },
  { value: "partner", labelKey: "admin.events.tab.partners" },
  { value: "archived", labelKey: "admin.events.tab.archived" },
];

export default function AdminEventsRoute() {
  const { t } = useTranslation();
  const f = useFormat();
  const vocab = useVocabulary();
  const [offset, setOffset] = useState(0);
  const [tab, setTab] = useState<Tab>("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);

  const isPending = tab === "pending";
  const isArchived = tab === "archived";
  // "Archivés" filters by status, the provenance tabs by origin — never both.
  const page = useAdminEventsPage(
    PAGE_SIZE,
    offset,
    isPending || isArchived ? undefined : tab || undefined,
    isArchived ? "archived" : undefined,
  );
  const pending = useEventsPendingReview(); // also drives the "À valider" count badge
  const categories = useCategories();
  const createEvent = useCreateNewhereEvent();
  const uploadCover = useUploadImage();
  const moderate = useModerateEvent();

  const pendingCount = pending.data?.total ?? 0;
  const items = isPending
    ? (pending.data?.items ?? [])
    : (page.data?.items ?? []);
  const loading = isPending ? pending.isLoading : page.isLoading;
  const total = page.data?.total ?? 0;
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + PAGE_SIZE, total);

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-serif text-3xl">Événements</h1>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button size="sm">{t("admin.events.new")}</Button>
          </DialogTrigger>
          <DialogContent className="max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl">
                {t("admin.events.createTitle")}
              </DialogTitle>
              <DialogDescription>
                {t("admin.events.createDetail")}
              </DialogDescription>
            </DialogHeader>
            <EventForm
              categories={categories.data ?? []}
              withRecurrence
              withFeatured
              withCover
              withPublish
              submitting={createEvent.isPending || uploadCover.isPending}
              submitLabel={t("action.save")}
              onSubmit={(values, reset) => {
                const { imageFiles, ...body } = values;
                return saveThenUploadImages({
                  save: () =>
                    createEvent.mutateAsync(body) as Promise<{ id: string }>,
                  imageFiles,
                  upload: (entityId, file, isCover) =>
                    uploadCover.mutateAsync({
                      entityType: "event",
                      entityId,
                      file,
                      isCover,
                    }),
                  onSaved: () => {
                    reset();
                    setCreateOpen(false);
                  },
                  savedMessage: t("event.form.created"),
                });
              }}
            />
          </DialogContent>
        </Dialog>
      </div>

      <div className="flex flex-wrap gap-1">
        {FILTERS.map((filter) => (
          <Button
            key={filter.value}
            size="sm"
            variant={tab === filter.value ? "secondary" : "ghost"}
            onClick={() => {
              setTab(filter.value);
              setOffset(0);
            }}
          >
            {t(filter.labelKey)}
            {filter.value === "pending" && pendingCount > 0 && (
              <Badge className="ml-1.5 border-transparent bg-brand px-1.5 text-background">
                {pendingCount}
              </Badge>
            )}
          </Button>
        ))}
      </div>

      {page.error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(page.error)}
        </p>
      )}

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={CalendarPlus}
          title={
            isPending ? t("admin.events.emptyPending") : t("finder.empty.title")
          }
          description={
            isPending
              ? t("admin.events.emptyPendingHint")
              : t("admin.events.emptyHint")
          }
        />
      ) : (
        <div className="space-y-2">
          {items.map((e) => (
            <Card
              key={e.id}
              className="flex items-center justify-between gap-3 p-3 shadow-sm"
            >
              <div className="flex items-center gap-3">
                {/* Creator avatar (partner logo / NewHere brand) in front of the row. */}
                <UserAvatar
                  name={e.publisher.name}
                  src={e.publisher.logo_url}
                  className="size-9 shrink-0"
                />
                {e.cover_url && (
                  <img
                    src={e.cover_url}
                    alt={e.title}
                    className="size-12 shrink-0 rounded-md object-cover"
                    loading="lazy"
                  />
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      to={`/admin/events/${e.slug}`}
                      className="font-serif text-lg leading-tight hover:underline"
                    >
                      {e.title}
                    </Link>
                    <Badge
                      variant="secondary"
                      className="font-sans font-normal"
                    >
                      {vocab.label("contentStatus", e.status)}
                    </Badge>
                    {e.is_featured && (
                      <Badge className="border-transparent bg-brand/15 text-brand-ink">
                        {t("admin.featured")}
                      </Badge>
                    )}
                    {e.source_type && e.source_type !== "manual" && (
                      <Badge className="border-transparent bg-accent-blue/15 text-accent-blue-ink">
                        {t("admin.events.tab.imported")}
                      </Badge>
                    )}
                    {!e.publisher.is_first_party && (
                      <Badge
                        variant="outline"
                        className="font-sans font-normal"
                      >
                        {e.publisher.name}
                      </Badge>
                    )}
                    {e.embedded && (
                      <Badge className="border-transparent bg-success/15 text-success">
                        {t("admin.column.indexed")}
                      </Badge>
                    )}
                  </div>
                  {/* The list carried no date at all, so a past event was indistinguishable
                      from an upcoming one (client audit 2026-08-17). */}
                  <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                    {e.next_occurrence_start
                      ? f.dateTime(e.next_occurrence_start)
                      : t("admin.noDate")}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                {e.status === "pending_review" && (
                  <ModerationActions
                    pending={moderate.isPending}
                    moderate={(decision, reason) =>
                      moderate.mutateAsync({ id: e.id, decision, reason })
                    }
                  />
                )}
                <Button asChild size="sm" variant="secondary">
                  <Link to={`/admin/events/${e.slug}`}>
                    {t("action.details")}
                  </Link>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setEditingSlug(e.slug)}
                >
                  {t("action.edit")}
                </Button>
                {e.status !== "archived" && (
                  <EventDangerActions eventId={e.id} title={e.title} />
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {!isPending && total > PAGE_SIZE && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>{t("admin.pager.range", { from, to, total })}</span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={offset === 0}
              onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
            >
              {t("public.previous")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={offset + PAGE_SIZE >= total}
              onClick={() => setOffset((o) => o + PAGE_SIZE)}
            >
              {t("public.next")}
            </Button>
          </div>
        </div>
      )}

      <EditEventDialog
        slug={editingSlug}
        onClose={() => setEditingSlug(null)}
      />
    </section>
  );
}

function EditEventDialog({
  slug,
  onClose,
}: {
  slug: string | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const detail = useEventDetail(slug);
  const categories = useCategories();
  const updateEvent = useUpdateNewhereEvent();
  const uploadCover = useUploadImage();

  const event = detail.data;
  const initial: Partial<EventFormValues> | undefined = event && {
    title: event.title,
    description: event.description,
    venue_name: event.venue_name,
    address: event.address,
    category_slugs: event.categories.map((c) => c.slug),
    tags: event.tags ?? [],
    primary_category_slug:
      event.categories.find((c) => c.is_primary)?.slug ?? "",
    is_free: event.is_free,
    price_cents: event.price_cents,
    member_discount_pct: event.member_discount_pct,
    presale_price_cents: event.presale_price_cents,
    presale_until: event.presale_until,
    status: event.status,
    is_featured: event.is_featured,
  };

  return (
    <Dialog open={slug !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">
            {t("partner.editEvent.title")}
          </DialogTitle>
          <DialogDescription>{t("partner.editEvent.detail")}</DialogDescription>
        </DialogHeader>
        {detail.isLoading || !event || !initial ? (
          <div className="space-y-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-9 w-2/3" />
          </div>
        ) : (
          <div className="space-y-4">
            <EventImageManager entityId={event.id} images={event.images} />
            <EventForm
              mode="edit"
              categories={categories.data ?? []}
              withFeatured
              withPublish
              initialValues={initial}
              initialOccurrences={event.occurrences.map((o) => ({
                id: o.id,
                start_at: o.start_at,
                end_at: o.end_at,
                participant_count: o.participant_count,
              }))}
              submitting={updateEvent.isPending || uploadCover.isPending}
              submitLabel={t("action.save")}
              onSubmit={(values, reset) =>
                saveThenUploadImages({
                  save: async () => {
                    await updateEvent.mutateAsync({
                      id: event.id,
                      body: {
                        title: values.title,
                        description: values.description,
                        venue_name: values.venue_name,
                        address: values.address,
                        category_slugs: values.category_slugs,
                        tags: values.tags,
                        primary_category_slug: values.primary_category_slug,
                        is_free: values.is_free,
                        price_cents: values.price_cents,
                        member_discount_pct: values.member_discount_pct,
                        presale_price_cents: values.presale_price_cents,
                        presale_until: values.presale_until,
                        clear_presale: values.clear_presale,
                        currency: values.currency,
                        status: values.status,
                        is_featured: values.is_featured,
                        occurrences: values.occurrences,
                      },
                    });
                    return { id: event.id };
                  },
                  imageFiles: values.imageFiles,
                  upload: (entityId, file, isCover) =>
                    uploadCover.mutateAsync({
                      entityType: "event",
                      entityId,
                      file,
                      isCover,
                    }),
                  onSaved: () => {
                    reset();
                    onClose();
                  },
                  savedMessage: t("event.form.updated"),
                })
              }
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
