import { Calendar } from "lucide-react";
import { useState } from "react";
import { useNavigate, useOutletContext } from "react-router";
import { toast } from "sonner";

import {
  EventForm,
  type EventFormValues,
} from "@/components/events/event-form";
import { EventImageManager } from "@/components/images/event-image-manager";
import { PartnerDocuments } from "@/components/legal/partner-documents";
import { ImageUpload } from "@/components/images/image-upload";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { EventDangerActions } from "@/components/events/event-danger-actions";
import { useTranslation } from "@/i18n";
import { apiFetch } from "@/lib/api";
import { saveThenUploadImages } from "@/lib/cover-upload";
import { errorMessage } from "@/lib/errors";
import {
  useCategories,
  useCreateEvent,
  useEventDetail,
  usePartnerEvents,
  useSetEventStatus,
  useUpdateNewhereEvent,
  useUploadImage,
} from "@/lib/queries";
import { useFormat } from "@/lib/use-format";
import { useVocabulary } from "@/lib/use-vocabulary";
import type { PartnerOutletContext } from "@/routes/partner/layout";

export default function PartnerEventsRoute() {
  const { t } = useTranslation();
  const f = useFormat();
  const vocab = useVocabulary();
  const { partner } = useOutletContext<PartnerOutletContext>();
  const navigate = useNavigate();
  const events = usePartnerEvents(true);
  const categories = useCategories();
  const createEvent = useCreateEvent();
  const setEventStatus = useSetEventStatus();
  const uploadCover = useUploadImage();
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const busy = createEvent.isPending || setEventStatus.isPending;

  // Create outcomes are toasted by `saveThenUploadImages`; this banner covers the rest.
  const error = setEventStatus.error ?? (events.error as unknown) ?? null;

  async function openManage(slug: string) {
    // Imperative: resolve the first occurrence then navigate to its manage screen.
    const detail = await apiFetch<{ occurrences: { id: string }[] }>(
      `/events/${slug}`,
    );
    const occ = detail.occurrences[0];
    if (occ) navigate(`/occurrence/${occ.id}/checkin`);
  }

  return (
    <div className="space-y-6">
      {error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(error)}
        </p>
      )}

      <section className="space-y-3 rounded-md border p-4">
        <h2 className="font-serif text-2xl">{t("partner.events.create")}</h2>
        <EventForm
          categories={categories.data ?? []}
          withRecurrence
          withCover
          moderated
          submitting={createEvent.isPending || uploadCover.isPending}
          onSubmit={(values, reset) => {
            // `imageFiles` are Files: they must not reach the JSON body (they serialize to {}).
            const { imageFiles, ...body } = values;
            return saveThenUploadImages({
              save: () =>
                createEvent.mutateAsync({
                  ...body,
                  city_id: partner.city_id,
                  partner_id: partner.id,
                }) as Promise<{ id: string }>,
              imageFiles,
              upload: (entityId, file, isCover) =>
                uploadCover.mutateAsync({
                  entityType: "event",
                  entityId,
                  file,
                  isCover,
                }),
              onSaved: reset,
              savedMessage: t("event.form.created"),
            });
          }}
        />
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl">{t("partner.events.title")}</h2>
        {(events.data ?? []).length === 0 && (
          <EmptyState
            icon={Calendar}
            title={t("finder.empty.title")}
            description={t("partner.events.emptyHint")}
          />
        )}
        {(events.data ?? []).map((e) => (
          <div
            key={e.id}
            className="flex items-center justify-between gap-2 rounded-md border p-2"
          >
            <div className="text-sm">
              <div className="font-medium">
                {e.title}{" "}
                <span className="rounded bg-secondary px-1.5 py-0.5 text-xs">
                  {vocab.label("contentStatus", e.status)}
                </span>
              </div>
              <div className="text-muted-foreground">
                {e.is_free ? t("price.free") : f.price(e.price_cents)}
                {e.next_occurrence_start
                  ? ` · ${f.dateTime(e.next_occurrence_start)}`
                  : ` · ${t("event.card.noDateLeft")}`}
                {e.status === "published" && (
                  <>
                    {" · "}
                    <a
                      className="text-primary underline-offset-4 hover:underline"
                      href={`/public/events/${e.slug}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t("partner.publicPage")}
                    </a>
                  </>
                )}
              </div>
              {e.status === "rejected" && e.moderation_note && (
                <p className="mt-1 text-xs text-destructive">
                  {t("partner.events.rejected", { reason: e.moderation_note })}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <ImageUpload entityType="event" entityId={e.id} />
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => setEditingSlug(e.slug)}
              >
                {t("action.edit")}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => void openManage(e.slug)}
              >
                {t("partner.manage")}
              </Button>
              {/* A partner can't self-publish (ADR-072): "publishing" submits for review. */}
              {e.status === "published" ? (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    setEventStatus.mutate({ id: e.id, status: "draft" })
                  }
                >
                  {t("partner.unpublish")}
                </Button>
              ) : e.status === "pending_review" ? (
                <Button size="sm" variant="ghost" disabled>
                  {t("partner.awaitingReview")}
                </Button>
              ) : e.status === "archived" ? null : (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    setEventStatus.mutate({ id: e.id, status: "published" })
                  }
                >
                  {t("partner.submitForReview")}
                </Button>
              )}
              {e.status !== "archived" && (
                <EventDangerActions eventId={e.id} title={e.title} />
              )}
            </div>
          </div>
        ))}
      </section>

      <EditEventDialog
        slug={editingSlug}
        onClose={() => setEditingSlug(null)}
      />
    </div>
  );
}

// Edit the partner's own event (definition + dates, ADR-031). Mirrors the admin dialog but with
// no featured toggle (privileged, staff-only — ADR-048).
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
            {event.partner_id && (
              <PartnerDocuments
                partnerId={event.partner_id}
                eventId={event.id}
              />
            )}
            <EventForm
              mode="edit"
              moderated
              categories={categories.data ?? []}
              initialValues={initial}
              initialOccurrences={event.occurrences.map((o) => ({
                id: o.id,
                start_at: o.start_at,
                end_at: o.end_at,
                participant_count: o.participant_count,
              }))}
              submitting={updateEvent.isPending || uploadCover.isPending}
              submitLabel={t("action.save")}
              onSubmit={async (values, reset) => {
                try {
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
                      occurrences: values.occurrences,
                    },
                  });
                  // Existing events already have a gallery, so a newly picked image is added
                  // rather than forced as the cover — the cover is chosen in the manager above.
                  for (const file of values.imageFiles ?? []) {
                    await uploadCover.mutateAsync({
                      entityType: "event",
                      entityId: event.id,
                      file,
                      isCover: false,
                    });
                  }
                  reset();
                  onClose();
                  toast.success(t("event.form.updated"));
                } catch (e) {
                  toast.error(errorMessage(e));
                }
              }}
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
