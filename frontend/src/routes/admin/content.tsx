import { EventForm } from "@/components/events/event-form";
import { ImageUpload } from "@/components/images/image-upload";
import { OfferForm } from "@/components/offers/offer-form";
import { errorMessage } from "@/lib/errors";
import {
  useCategories,
  useCreateNewhereEvent,
  useCreateNewhereOffer,
  useNewhereEvents,
  useNewhereOffers,
} from "@/lib/queries";

// First-party NewHere content (ADR-048): events & offers published without a partner.
export default function AdminContentRoute() {
  const categories = useCategories();
  const newhereEvents = useNewhereEvents();
  const newhereOffers = useNewhereOffers();
  const createEvent = useCreateNewhereEvent();
  const createOffer = useCreateNewhereOffer();
  const busy = createEvent.isPending || createOffer.isPending;
  const error = createEvent.error ?? createOffer.error ?? null;
  const msg = createEvent.isSuccess
    ? "Événement NewHere créé."
    : createOffer.isSuccess
      ? "Offre NewHere créée."
      : null;

  return (
    <section className="space-y-3">
      <h2 className="font-semibold">Contenu NewHere</h2>
      <p className="text-sm text-muted-foreground">
        Events et offres publiés directement par NewHere (sans partenaire).
      </p>
      {msg && <p className="rounded-md bg-secondary p-2 text-sm">{msg}</p>}
      {error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(error)}
        </p>
      )}

      <div className="space-y-3 rounded-md border p-3">
        <h3 className="text-sm font-medium">Créer un événement NewHere</h3>
        <EventForm
          categories={categories.data ?? []}
          withRecurrence
          withFeatured
          submitting={busy}
          submitLabel="Créer l'événement"
          onSubmit={(values, reset) =>
            createEvent.mutate(values, { onSuccess: reset })
          }
        />
      </div>

      <div className="space-y-3 rounded-md border p-3">
        <h3 className="text-sm font-medium">Créer une offre NewHere</h3>
        <OfferForm
          withFeatured
          submitting={busy}
          onSubmit={(values, reset) =>
            createOffer.mutate(values, { onSuccess: reset })
          }
        />
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-medium">Events NewHere (image)</h3>
        {(newhereEvents.data ?? []).length === 0 && (
          <p className="text-sm text-muted-foreground">Aucun event NewHere.</p>
        )}
        {(newhereEvents.data ?? []).map((e) => (
          <div
            key={e.id}
            className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm"
          >
            <div className="flex items-center gap-2">
              {e.cover_url && (
                <img
                  src={e.cover_url}
                  alt=""
                  className="h-10 w-10 rounded object-cover"
                  loading="lazy"
                />
              )}
              <span className="font-medium">{e.title}</span>
              <span className="rounded bg-secondary px-1.5 py-0.5 text-xs">
                {e.status}
              </span>
            </div>
            <ImageUpload entityType="event" entityId={e.id} />
          </div>
        ))}
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-medium">Offres NewHere (image)</h3>
        {(newhereOffers.data ?? []).length === 0 && (
          <p className="text-sm text-muted-foreground">Aucune offre NewHere.</p>
        )}
        {(newhereOffers.data ?? []).map((o) => (
          <div
            key={o.id}
            className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm"
          >
            <div className="flex items-center gap-2">
              {o.cover_url && (
                <img
                  src={o.cover_url}
                  alt=""
                  className="h-10 w-10 rounded object-cover"
                  loading="lazy"
                />
              )}
              <span className="font-medium">{o.title}</span>
              <span className="rounded bg-secondary px-1.5 py-0.5 text-xs">
                {o.status}
              </span>
            </div>
            <ImageUpload entityType="offer" entityId={o.id} />
          </div>
        ))}
      </div>
    </section>
  );
}
