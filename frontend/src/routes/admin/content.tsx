import { useState } from "react";
import { toast } from "sonner";

import { EventForm, type EventFormValues } from "@/components/events/event-form";
import { ImageUpload } from "@/components/images/image-upload";
import { OfferForm } from "@/components/offers/offer-form";
import { Badge } from "@/components/ui/badge";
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
import { errorMessage } from "@/lib/errors";
import {
  useCategories,
  useCreateNewhereEvent,
  useCreateNewhereOffer,
  useEventDetail,
  useNewhereEventsPage,
  useNewhereOffers,
  useUpdateNewhereEvent,
} from "@/lib/queries";

const PAGE_SIZE = 10;

// First-party NewHere content (ADR-048): events (paginated list + create/edit dialogs) and offers.
export default function AdminContentRoute() {
  return (
    <div className="space-y-10">
      <NewhereEventsSection />
      <NewhereOffersSection />
    </div>
  );
}

function NewhereEventsSection() {
  const [offset, setOffset] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);

  const page = useNewhereEventsPage(PAGE_SIZE, offset);
  const categories = useCategories();
  const createEvent = useCreateNewhereEvent();

  const items = page.data?.items ?? [];
  const total = page.data?.total ?? 0;
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + PAGE_SIZE, total);

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-serif text-2xl">Événements NewHere</h2>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button size="sm">Créer un événement</Button>
          </DialogTrigger>
          <DialogContent className="max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl">
                Nouvel événement NewHere
              </DialogTitle>
              <DialogDescription>
                Publié directement par NewHere (sans partenaire).
              </DialogDescription>
            </DialogHeader>
            <EventForm
              categories={categories.data ?? []}
              withRecurrence
              withFeatured
              submitting={createEvent.isPending}
              submitLabel="Créer l'événement"
              onSubmit={(values, reset) =>
                createEvent.mutate(values, {
                  onSuccess: () => {
                    reset();
                    setCreateOpen(false);
                    toast.success("Événement NewHere créé.");
                  },
                  onError: (e) => toast.error(errorMessage(e)),
                })
              }
            />
          </DialogContent>
        </Dialog>
      </div>

      {page.error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(page.error)}
        </p>
      )}

      {page.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun event NewHere.</p>
      ) : (
        <div className="space-y-2">
          {items.map((e) => (
            <Card
              key={e.id}
              className="flex items-center justify-between gap-3 p-3 shadow-sm"
            >
              <div className="flex items-center gap-3">
                {e.cover_url && (
                  <img
                    src={e.cover_url}
                    alt=""
                    className="size-12 shrink-0 rounded-md object-cover"
                    loading="lazy"
                  />
                )}
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-serif text-lg leading-tight">
                      {e.title}
                    </span>
                    <Badge variant="secondary" className="font-sans font-normal">
                      {e.status}
                    </Badge>
                    {e.is_featured && (
                      <Badge className="border-transparent bg-brand/15 text-brand-ink">
                        À la une
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <ImageUpload entityType="event" entityId={e.id} />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setEditingSlug(e.slug)}
                >
                  Modifier
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {total > PAGE_SIZE && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            {from}–{to} sur {total}
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={offset === 0}
              onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
            >
              Précédent
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={offset + PAGE_SIZE >= total}
              onClick={() => setOffset((o) => o + PAGE_SIZE)}
            >
              Suivant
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
  const detail = useEventDetail(slug);
  const categories = useCategories();
  const updateEvent = useUpdateNewhereEvent();

  const event = detail.data;
  const initial: Partial<EventFormValues> | undefined = event && {
    title: event.title,
    description: event.description,
    category_slugs: event.categories.map((c) => c.slug),
    primary_category_slug:
      event.categories.find((c) => c.is_primary)?.slug ?? "",
    is_free: event.is_free,
    price_cents: event.price_cents,
    status: event.status,
    is_featured: event.is_featured,
  };

  return (
    <Dialog open={slug !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">
            Modifier l'événement
          </DialogTitle>
          <DialogDescription>
            Les dates/occurrences ne sont pas modifiables ici (ADR-031).
          </DialogDescription>
        </DialogHeader>
        {detail.isLoading || !event || !initial ? (
          <div className="space-y-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-9 w-2/3" />
          </div>
        ) : (
          <EventForm
            mode="edit"
            categories={categories.data ?? []}
            withFeatured
            initialValues={initial}
            initialOccurrences={event.occurrences.map((o) => ({
              id: o.id,
              start_at: o.start_at,
              participant_count: o.participant_count,
            }))}
            submitting={updateEvent.isPending}
            submitLabel="Enregistrer"
            onSubmit={(values, reset) =>
              updateEvent.mutate(
                {
                  id: event.id,
                  body: {
                    title: values.title,
                    description: values.description,
                    category_slugs: values.category_slugs,
                    primary_category_slug: values.primary_category_slug,
                    is_free: values.is_free,
                    price_cents: values.price_cents,
                    currency: values.currency,
                    status: values.status,
                    is_featured: values.is_featured,
                    occurrences: values.occurrences,
                  },
                },
                {
                  onSuccess: () => {
                    reset();
                    onClose();
                    toast.success("Événement mis à jour.");
                  },
                  onError: (e) => toast.error(errorMessage(e)),
                },
              )
            }
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function NewhereOffersSection() {
  const newhereOffers = useNewhereOffers();
  const createOffer = useCreateNewhereOffer();

  return (
    <section className="space-y-3">
      <h2 className="font-serif text-2xl">Offres NewHere</h2>

      <Card className="space-y-3 p-4 shadow-sm">
        <h3 className="text-sm font-medium">Créer une offre NewHere</h3>
        <OfferForm
          withFeatured
          submitting={createOffer.isPending}
          onSubmit={(values, reset) =>
            createOffer.mutate(values, {
              onSuccess: () => {
                reset();
                toast.success("Offre NewHere créée.");
              },
              onError: (e) => toast.error(errorMessage(e)),
            })
          }
        />
      </Card>

      <div className="space-y-2">
        {(newhereOffers.data ?? []).length === 0 && (
          <p className="text-sm text-muted-foreground">Aucune offre NewHere.</p>
        )}
        {(newhereOffers.data ?? []).map((o) => (
          <Card
            key={o.id}
            className="flex items-center justify-between gap-3 p-3 text-sm shadow-sm"
          >
            <div className="flex items-center gap-3">
              {o.cover_url && (
                <img
                  src={o.cover_url}
                  alt=""
                  className="size-12 rounded-md object-cover"
                  loading="lazy"
                />
              )}
              <span className="font-serif text-lg leading-tight">{o.title}</span>
              <Badge variant="secondary" className="font-sans font-normal">
                {o.status}
              </Badge>
            </div>
            <ImageUpload entityType="offer" entityId={o.id} />
          </Card>
        ))}
      </div>
    </section>
  );
}
