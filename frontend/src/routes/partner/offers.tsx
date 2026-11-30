import { Tag } from "lucide-react";
import { useState } from "react";
import { useOutletContext } from "react-router";

import { ImageUpload } from "@/components/images/image-upload";
import { OfferDangerActions } from "@/components/offers/offer-danger-actions";
import { OfferForm } from "@/components/offers/offer-form";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useTranslation } from "@/i18n";
import { saveThenUploadImages } from "@/lib/cover-upload";
import { errorMessage } from "@/lib/errors";
import {
  useCreateOffer,
  usePartnerOffers,
  useSetOfferStatus,
  useUploadImage,
} from "@/lib/queries";
import { useVocabulary } from "@/lib/use-vocabulary";
import type { PartnerOutletContext } from "@/routes/partner/layout";

const STATUS_TABS = ["active", "archived"] as const;

export default function PartnerOffersRoute() {
  const { t } = useTranslation();
  const vocab = useVocabulary();
  const { partner } = useOutletContext<PartnerOutletContext>();
  const [statusTab, setStatusTab] = useState<"active" | "archived">("active");
  const offers = usePartnerOffers(true);
  const createOffer = useCreateOffer();
  const setStatus = useSetOfferStatus();
  const uploadCover = useUploadImage();
  const busy =
    createOffer.isPending || setStatus.isPending || uploadCover.isPending;
  // Create failures are toasted by `saveThenUploadImages`; this banner covers the rest.
  const error = setStatus.error ?? (offers.error as unknown) ?? null;
  const shownOffers = (offers.data ?? []).filter((o) =>
    statusTab === "archived"
      ? o.status === "archived"
      : o.status !== "archived",
  );

  return (
    <div className="space-y-3">
      {error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(error)}
        </p>
      )}

      <div className="space-y-3 rounded-md border p-4">
        <h2 className="font-serif text-2xl">{t("partner.offers.create")}</h2>
        <OfferForm
          withCover
          moderated
          submitting={busy}
          onSubmit={(values, reset) => {
            // `imageFiles` are Files: they must not reach the JSON body (they serialize to {}).
            const { imageFiles, ...body } = values;
            return saveThenUploadImages({
              save: () =>
                createOffer.mutateAsync({
                  partner_id: partner.id,
                  ...body,
                }) as Promise<{ id: string }>,
              imageFiles,
              upload: (entityId, file, isCover) =>
                uploadCover.mutateAsync({
                  entityType: "offer",
                  entityId,
                  file,
                  isCover,
                }),
              onSaved: reset,
              savedMessage: t("offer.form.created"),
            });
          }}
        />
      </div>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl">{t("partner.offers.title")}</h2>
        <div className="flex gap-1">
          {STATUS_TABS.map((tab) => (
            <Button
              key={tab}
              size="sm"
              variant={statusTab === tab ? "secondary" : "ghost"}
              onClick={() => setStatusTab(tab)}
            >
              {tab === "archived"
                ? t("partner.tab.archived")
                : t("partner.tab.active")}
            </Button>
          ))}
        </div>
        {shownOffers.length === 0 && (
          <EmptyState
            icon={Tag}
            title={
              statusTab === "archived"
                ? t("partner.offers.emptyArchived")
                : t("offers.empty.title")
            }
            description={t("partner.offers.emptyHint")}
          />
        )}
        {shownOffers.map((o) => (
          <div
            key={o.id}
            className="flex items-center justify-between gap-2 rounded-md border p-2"
          >
            <div className="text-sm">
              <div className="font-medium">
                {o.title}{" "}
                <span className="rounded bg-secondary px-1.5 py-0.5 text-xs">
                  {vocab.label("contentStatus", o.status)}
                </span>
              </div>
              <div className="text-muted-foreground">
                {vocab.label("offerType", o.offer_type)}
                {" · "}
                {t("partner.offers.redemptions", {
                  count: o.redemption_count ?? 0,
                })}
              </div>
              {o.status === "rejected" && o.moderation_note && (
                <p className="mt-1 text-xs text-destructive">
                  {t("partner.events.rejected", { reason: o.moderation_note })}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <ImageUpload entityType="offer" entityId={o.id} />
              {/* A partner can't self-publish (ADR-072): "publishing" submits for review.
                  Archive/delete live in the ⋯ menu (OfferDangerActions). */}
              {o.status === "pending_review" ? (
                <Button size="sm" variant="outline" disabled>
                  {t("partner.awaitingReview")}
                </Button>
              ) : o.status === "published" || o.status === "archived" ? null : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    setStatus.mutate({ id: o.id, status: "published" })
                  }
                >
                  {t("partner.submitForReview")}
                </Button>
              )}
              <OfferDangerActions
                offerId={o.id}
                title={o.title}
                status={o.status}
              />
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
