import { Tag } from "lucide-react";
import { useState } from "react";

import { ModerationActions } from "@/components/admin/moderation-actions";
import { OfferDangerActions } from "@/components/offers/offer-danger-actions";
import { OfferForm, type OfferFormValues } from "@/components/offers/offer-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { CONTENT_STATUS_LABELS, OFFER_TYPE_LABELS } from "@/lib/constants";
import { saveThenUploadCover } from "@/lib/cover-upload";
import { errorMessage } from "@/lib/errors";
import {
  useCreateNewhereOffer,
  useModerateOffer,
  useNewhereOffersPage,
  useOfferDetail,
  useOffersPendingReview,
  useUpdateNewhereOffer,
  useUploadImage,
} from "@/lib/queries";

const PAGE_SIZE = 10;

// First-party NewHere offers (ADR-048): paginated list + create/edit dialogs.
const STATUS_TABS: { value: "active" | "archived"; label: string }[] = [
  { value: "active", label: "En cours" },
  { value: "archived", label: "Archivées" },
];

export default function AdminOffersRoute() {
  const [offset, setOffset] = useState(0);
  const [statusTab, setStatusTab] = useState<"active" | "archived">("active");
  const [createOpen, setCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const page = useNewhereOffersPage(PAGE_SIZE, offset, statusTab);
  const createOffer = useCreateNewhereOffer();
  const uploadCover = useUploadImage();

  const items = page.data?.items ?? [];
  const total = page.data?.total ?? 0;
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + PAGE_SIZE, total);

  return (
    <section className="space-y-3">
      <PartnerOffersReviewQueue />
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-serif text-3xl">Offres NewHere</h1>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button size="sm">Créer une offre</Button>
          </DialogTrigger>
          <DialogContent className="max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl">
                Nouvelle offre NewHere
              </DialogTitle>
              <DialogDescription>
                Publiée directement par NewHere (sans partenaire).
              </DialogDescription>
            </DialogHeader>
            <OfferForm
              withFeatured
              withCover
              submitting={createOffer.isPending || uploadCover.isPending}
              onSubmit={(values, reset) => {
                const { coverFile, ...body } = values;
                return saveThenUploadCover({
                  save: () =>
                    createOffer.mutateAsync(body) as Promise<{ id: string }>,
                  coverFile,
                  upload: (entityId, file) =>
                    uploadCover.mutateAsync({
                      entityType: "offer",
                      entityId,
                      file,
                      isCover: true,
                    }),
                  onSaved: () => {
                    reset();
                    setCreateOpen(false);
                  },
                  savedMessage: "Offre NewHere créée.",
                });
              }}
            />
          </DialogContent>
        </Dialog>
      </div>

      <div className="flex gap-1">
        {STATUS_TABS.map((t) => (
          <Button
            key={t.value}
            size="sm"
            variant={statusTab === t.value ? "secondary" : "ghost"}
            onClick={() => {
              setStatusTab(t.value);
              setOffset(0);
            }}
          >
            {t.label}
          </Button>
        ))}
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
        <EmptyState
          icon={Tag}
          title="Aucune offre NewHere"
          description="Crée une première offre first-party avec le bouton ci-dessus."
        />
      ) : (
        <div className="space-y-2">
          {items.map((o) => (
            <Card
              key={o.id}
              className="flex items-center justify-between gap-3 p-3 shadow-sm"
            >
              <div className="flex items-center gap-3">
                {o.cover_url && (
                  <img
                    src={o.cover_url}
                    alt=""
                    className="size-12 shrink-0 rounded-md object-cover"
                    loading="lazy"
                  />
                )}
                <div className="flex items-center gap-1.5">
                  <span className="font-serif text-lg leading-tight">
                    {o.title}
                  </span>
                  <Badge variant="secondary" className="font-sans font-normal">
                    {CONTENT_STATUS_LABELS[o.status] ?? o.status}
                  </Badge>
                  {o.is_featured && (
                    <Badge className="border-transparent bg-brand/15 text-brand-ink">
                      À la une
                    </Badge>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {OFFER_TYPE_LABELS[o.offer_type] ?? o.offer_type}
                  </span>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setEditingId(o.id)}
                >
                  Modifier
                </Button>
                <OfferDangerActions offerId={o.id} status={o.status} />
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

      <EditOfferDialog id={editingId} onClose={() => setEditingId(null)} />
    </section>
  );
}

function EditOfferDialog({
  id,
  onClose,
}: {
  id: string | null;
  onClose: () => void;
}) {
  const detail = useOfferDetail(id);
  const updateOffer = useUpdateNewhereOffer();
  const uploadCover = useUploadImage();

  const offer = detail.data;
  const coverUrl =
    offer?.images.find((i) => i.is_cover)?.url ?? offer?.images[0]?.url ?? null;
  const initial: Partial<OfferFormValues> | undefined = offer && {
    title: offer.title,
    description: offer.description,
    offer_type: offer.offer_type,
    discount_pct: offer.discount_pct,
    gift_text: offer.gift_text,
    ends_at: offer.ends_at,
    status: offer.status === "published" ? "published" : "draft",
    is_featured: offer.is_featured,
  };

  return (
    <Dialog open={id !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">
            Modifier l'offre
          </DialogTitle>
          <DialogDescription>Édite la définition de l'offre.</DialogDescription>
        </DialogHeader>
        {detail.isLoading || !offer || !initial ? (
          <div className="space-y-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-9 w-2/3" />
          </div>
        ) : (
          <OfferForm
            withFeatured
            withCover
            initialCoverUrl={coverUrl}
            initialValues={initial}
            submitting={updateOffer.isPending || uploadCover.isPending}
            submitLabel="Enregistrer"
            onSubmit={(values, reset) =>
              saveThenUploadCover({
                save: async () => {
                  await updateOffer.mutateAsync({
                    id: offer.id,
                    body: {
                      title: values.title,
                      description: values.description,
                      offer_type: values.offer_type,
                      ends_at: values.ends_at,
                      status: values.status,
                      is_featured: values.is_featured,
                    },
                  });
                  return { id: offer.id };
                },
                coverFile: values.coverFile,
                upload: (entityId, file) =>
                  uploadCover.mutateAsync({
                    entityType: "offer",
                    entityId,
                    file,
                    isCover: true,
                  }),
                onSaved: () => {
                  reset();
                  onClose();
                },
                savedMessage: "Offre mise à jour.",
              })
            }
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

// Partner offers awaiting NewHere review (ADR-072): accept/reject with a reason.
function PartnerOffersReviewQueue() {
  const queue = useOffersPendingReview();
  const moderate = useModerateOffer();
  const items = (queue.data?.items ?? []).filter((o) => o.partner_id !== null);

  // Always rendered (even when empty) so admins know where partner-offer moderation lives.
  return (
    <div className="space-y-2 rounded-md border border-brand/30 bg-brand/5 p-3">
      <h2 className="font-semibold">
        Offres partenaires à valider ({items.length})
      </h2>
      {items.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Aucune offre partenaire en attente de validation pour le moment.
        </p>
      )}
      {items.map((o) => (
        <Card
          key={o.id}
          className="flex flex-wrap items-center justify-between gap-2 p-2"
        >
          <div className="text-sm">
            <span className="font-medium">{o.title}</span>{" "}
            <span className="text-muted-foreground">· {o.publisher.name}</span>
          </div>
          <ModerationActions
            pending={moderate.isPending}
            moderate={(decision, reason) =>
              moderate.mutateAsync({ id: o.id, decision, reason })
            }
          />
        </Card>
      ))}
    </div>
  );
}
