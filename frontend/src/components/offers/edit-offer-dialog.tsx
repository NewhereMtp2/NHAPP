import {
  OfferForm,
  type OfferFormValues,
} from "@/components/offers/offer-form";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useTranslation } from "@/i18n";
import { saveThenUploadImages } from "@/lib/cover-upload";
import {
  useOfferDetail,
  useUpdateNewhereOffer,
  useUploadImage,
} from "@/lib/queries";

// Edit an offer — shared by the admin list and the partner's « Services & Produits » (client
// feedback 2026-12-14: partners could archive/duplicate/delete but not edit).
export function EditOfferDialog({
  id,
  onClose,
  staff = false,
}: {
  id: string | null;
  onClose: () => void;
  staff?: boolean; // admin: featured flag + staff-only types; partner: moderated (ADR-072)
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
            withFeatured={staff}
            withCover
            withStaffTypes={staff}
            moderated={!staff}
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
                      ...(staff ? { is_featured: values.is_featured } : {}),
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
