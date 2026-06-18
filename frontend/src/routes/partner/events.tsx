import { useNavigate, useOutletContext } from "react-router";

import { EventForm } from "@/components/events/event-form";
import { ImageUpload } from "@/components/images/image-upload";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import {
  useCategories,
  useCreateEvent,
  usePartnerEvents,
  useSetEventStatus,
} from "@/lib/queries";
import type { PartnerOutletContext } from "@/routes/partner/layout";

export default function PartnerEventsRoute() {
  const { partner } = useOutletContext<PartnerOutletContext>();
  const navigate = useNavigate();
  const events = usePartnerEvents(true);
  const categories = useCategories();
  const createEvent = useCreateEvent();
  const setEventStatus = useSetEventStatus();
  const busy = createEvent.isPending || setEventStatus.isPending;

  const error =
    createEvent.error ?? setEventStatus.error ?? (events.error as unknown) ?? null;
  const message = createEvent.isSuccess ? "Événement créé." : null;

  async function openCheckin(slug: string) {
    // Imperative: resolve the first occurrence then navigate (no cacheable state).
    const detail = await apiFetch<{ occurrences: { id: string }[] }>(
      `/events/${slug}`,
    );
    const occ = detail.occurrences[0];
    if (occ) navigate(`/occurrence/${occ.id}/checkin`);
  }

  return (
    <div className="space-y-6">
      {message && (
        <p className="rounded-md bg-secondary p-2 text-sm">{message}</p>
      )}
      {error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(error)}
        </p>
      )}

      <section className="space-y-3 rounded-md border p-4">
        <h2 className="font-semibold">Créer un événement</h2>
        <EventForm
          categories={categories.data ?? []}
          withRecurrence
          submitting={busy}
          onSubmit={(values, reset) =>
            createEvent.mutate(
              { ...values, city_id: partner.city_id, partner_id: partner.id },
              { onSuccess: reset },
            )
          }
        />
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Mes événements</h2>
        {(events.data ?? []).length === 0 && (
          <p className="text-sm text-muted-foreground">Aucun événement.</p>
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
                  {e.status}
                </span>
              </div>
              <div className="text-muted-foreground">
                {e.is_free
                  ? "Gratuit"
                  : `${((e.price_cents ?? 0) / 100).toFixed(2)} €`}
                {e.next_occurrence_start
                  ? ` · ${new Date(e.next_occurrence_start).toLocaleString()}`
                  : ""}
                {e.status === "published" && (
                  <>
                    {" · "}
                    <a
                      className="text-primary underline-offset-4 hover:underline"
                      href={`/public/events/${e.slug}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      page publique
                    </a>
                  </>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <ImageUpload entityType="event" entityId={e.id} />
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => void openCheckin(e.slug)}
              >
                Check-in
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  setEventStatus.mutate({
                    id: e.id,
                    status: e.status === "published" ? "draft" : "published",
                  })
                }
              >
                {e.status === "published" ? "Dépublier" : "Publier"}
              </Button>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
