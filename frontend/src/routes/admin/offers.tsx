import { Tag } from "lucide-react";
import { useState } from "react";

import { ModerationActions } from "@/components/admin/moderation-actions";
import { OfferDangerActions } from "@/components/offers/offer-danger-actions";
import {
  OfferForm,
  type OfferFormValues,
} from "@/components/offers/offer-form";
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
import { UserAvatar } from "@/components/ui/user-avatar";
import { useTranslation } from "@/i18n";
import { saveThenUploadImages } from "@/lib/cover-upload";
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
import { useVocabulary } from "@/lib/use-vocabulary";

const PAGE_SIZE = 10;

// First-party NewHere offers (ADR-048): paginated list + create/edit dialogs, with a partner
// "pending review" queue tab (ADR-072).
type Tab = "active" | "archived" | "pending";

const STATUS_TABS: Tab[] = ["active", "pending", "archived"];
const TAB_LABEL_KEY = {
  active: "admin.tab.active",
  pending: "admin.tab.pending",
  archived: "admin.tab.archived",
} as const;

export default function AdminOffersRoute() {
  const { t } = useTranslation();
  const vocab = useVocabulary();
  const [offset, setOffset] = useState(0);
  const [tab, setTab] = useState<Tab>("active");
  const [createOpen, setCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const isPending = tab === "pending";
  const page = useNewhereOffersPage(
    PAGE_SIZE,
    offset,
    tab === "archived" ? "archived" : "active",
  );
  const pending = useOffersPendingReview(); // partner offers + the "À valider" count badge
  const moderate = useModerateOffer();
  const createOffer = useCreateNewhereOffer();
  const uploadCover = useUploadImage();

  const pendingItems = (pending.data?.items ?? []).filter(
    (o) => o.partner_id !== null,
  );
  const items = isPending ? pendingItems : (page.data?.items ?? []);
  const loading = isPending ? pending.isLoading : page.isLoading;
  const total = page.data?.total ?? 0;
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + PAGE_SIZE, total);

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-serif text-3xl">{t("admin.offers.pageTitle")}</h1>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button size="sm">{t("admin.offers.new")}</Button>
          </DialogTrigger>
          <DialogContent className="max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl">
                {t("admin.offers.createTitle")}
              </DialogTitle>
              <DialogDescription>
                {t("admin.offers.createDetail")}
              </DialogDescription>
            </DialogHeader>
            <OfferForm
              withFeatured
              withCover
              withStaffTypes
              submitting={createOffer.isPending || uploadCover.isPending}
              onSubmit={(values, reset) => {
                const { imageFiles, ...body } = values;
                return saveThenUploadImages({
                  save: () =>
                    createOffer.mutateAsync(body) as Promise<{ id: string }>,
                  imageFiles,
                  upload: (entityId, file, isCover) =>
                    uploadCover.mutateAsync({
                      entityType: "offer",
                      entityId,
                      file,
                      isCover,
                    }),
                  onSaved: () => {
                    reset();
                    setCreateOpen(false);
                  },
                  savedMessage: t("admin.offers.created"),
                });
              }}
            />
          </DialogContent>
        </Dialog>
      </div>

      <div className="flex flex-wrap gap-1">
        {STATUS_TABS.map((value) => (
          <Button
            key={value}
            size="sm"
            variant={tab === value ? "secondary" : "ghost"}
            onClick={() => {
              setTab(value);
              setOffset(0);
            }}
          >
            {t(TAB_LABEL_KEY[value])}
            {value === "pending" && pendingItems.length > 0 && (
              <Badge className="ml-1.5 border-transparent bg-brand px-1.5 text-background">
                {pendingItems.length}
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
          icon={Tag}
          title={
            isPending ? t("admin.offers.emptyPending") : t("offers.empty.title")
          }
          description={
            isPending
              ? t("admin.offers.emptyPendingHint")
              : t("admin.offers.emptyHint")
          }
        />
      ) : (
        <div className="space-y-2">
          {items.map((o) => (
            <Card
              key={o.id}
              className="flex items-center justify-between gap-3 p-3 shadow-sm"
            >
              <div className="flex items-center gap-3">
                {/* Creator avatar (partner logo / NewHere brand) in front of the row. */}
                <UserAvatar
                  name={o.publisher.name}
                  src={o.publisher.logo_url}
                  className="size-9 shrink-0"
                />
                {o.cover_url && (
                  <img
                    src={o.cover_url}
                    alt={o.title}
                    className="size-12 shrink-0 rounded-md object-cover"
                    loading="lazy"
                  />
                )}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-serif text-lg leading-tight">
                    {o.title}
                  </span>
                  <Badge variant="secondary" className="font-sans font-normal">
                    {vocab.label("contentStatus", o.status)}
                  </Badge>
                  {o.is_featured && (
                    <Badge className="border-transparent bg-brand/15 text-brand-ink">
                      {t("admin.featured")}
                    </Badge>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {vocab.label("offerType", o.offer_type)}
                  </span>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {isPending ? (
                  <ModerationActions
                    pending={moderate.isPending}
                    moderate={(decision, reason) =>
                      moderate.mutateAsync({ id: o.id, decision, reason })
                    }
                  />
                ) : (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setEditingId(o.id)}
                    >
                      {t("action.edit")}
                    </Button>
                    <OfferDangerActions
                      offerId={o.id}
                      title={o.title}
                      status={o.status}
                    />
                  </>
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
  const { t } = useTranslation();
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
    price_cents: offer.price_cents,
    discount_pct: offer.discount_pct,
    gift_text: offer.gift_text,
    affiliate_url: offer.affiliate_url,
    ends_at: offer.ends_at,
    status: offer.status === "published" ? "published" : "draft",
    is_featured: offer.is_featured,
  };

  return (
    <Dialog open={id !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">
            {t("admin.offers.editTitle")}
          </DialogTitle>
          <DialogDescription>{t("admin.offers.editDetail")}</DialogDescription>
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
            withStaffTypes
            initialCoverUrl={coverUrl}
            initialValues={initial}
            submitting={updateOffer.isPending || uploadCover.isPending}
            submitLabel={t("action.save")}
            onSubmit={(values, reset) =>
              saveThenUploadImages({
                save: async () => {
                  await updateOffer.mutateAsync({
                    id: offer.id,
                    body: {
                      title: values.title,
                      description: values.description,
                      offer_type: values.offer_type,
                      // The benefit fields were missing here: editing an offer silently kept
                      // the old price/discount/gift whatever the form said.
                      price_cents: values.price_cents,
                      clear_price_cents: values.clear_price_cents,
                      discount_pct: values.discount_pct,
                      gift_text: values.gift_text,
                      affiliate_url: values.affiliate_url,
                      ends_at: values.ends_at,
                      status: values.status,
                      is_featured: values.is_featured,
                    },
                  });
                  return { id: offer.id };
                },
                imageFiles: values.imageFiles,
                upload: (entityId, file, isCover) =>
                  uploadCover.mutateAsync({
                    entityType: "offer",
                    entityId,
                    file,
                    isCover,
                  }),
                onSaved: () => {
                  reset();
                  onClose();
                },
                savedMessage: t("offer.form.updated"),
              })
            }
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
