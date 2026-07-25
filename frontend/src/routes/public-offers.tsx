import { ExternalLink, Gift } from "lucide-react";
import { useState } from "react";

import { EmbedEmpty, EmbedFrame, EmbedPager } from "@/components/public/embed";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select-field";
import { Skeleton } from "@/components/ui/skeleton";
import { OFFER_TYPES, OFFER_TYPE_LABELS } from "@/lib/constants";
import { errorMessage } from "@/lib/errors";
import { formatPrice, memberPriceCents } from "@/lib/pricing";
import { type PublicOfferCard, usePublicOffers } from "@/lib/queries";

const PAGE_SIZE = 12;

// Embeddable Services & Produits catalogue for the corporate site (ADR-077). Unauthenticated:
// a visitor sees the facial price and what membership would knock off it — there is nothing to
// redeem here, redeeming happens in the app.
export default function PublicOffersWidget() {
  const [offset, setOffset] = useState(0);
  const [type, setType] = useState("all");
  const [q, setQ] = useState("");

  const page = usePublicOffers(
    { offerType: type === "all" ? undefined : type, q },
    PAGE_SIZE,
    offset,
  );

  function filter(apply: () => void) {
    apply();
    setOffset(0);
  }

  const items = page.data?.items ?? [];

  return (
    <EmbedFrame
      title="Services & Produits"
      intro="Les avantages négociés chez nos partenaires locaux, réservés aux abonné·es."
    >
      <div className="flex flex-wrap items-end gap-2">
        <Input
          value={q}
          onChange={(e) => filter(() => setQ(e.target.value))}
          placeholder="Rechercher…"
          aria-label="Rechercher un service ou un produit"
          className="max-w-xs"
        />
        <SelectField
          name="offer_type"
          ariaLabel="Type"
          defaultValue="all"
          onValueChange={(v) => filter(() => setType(v))}
          options={[
            { value: "all", label: "Tous les types" },
            ...OFFER_TYPES.map((t) => ({ value: t.value, label: t.label })),
          ]}
        />
      </div>

      {page.error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(page.error)}
        </p>
      )}

      {page.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-56 w-full rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmbedEmpty message="Aucun Service & Produit ne correspond à votre recherche." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((o) => (
            <PublicOfferTile key={o.id} offer={o} />
          ))}
        </div>
      )}

      <EmbedPager
        total={page.data?.total ?? 0}
        limit={PAGE_SIZE}
        offset={offset}
        onOffset={setOffset}
      />
    </EmbedFrame>
  );
}

function PublicOfferTile({ offer }: { offer: PublicOfferCard }) {
  const memberCents = memberPriceCents(offer.price_cents, offer.discount_pct);

  return (
    <Card className="overflow-hidden shadow-sm transition hover:shadow-md">
      <div className="relative h-36 w-full">
        {offer.cover_url ? (
          <img
            src={offer.cover_url}
            alt=""
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-end bg-gradient-to-br from-brand to-brand-strong p-3">
            <span className="line-clamp-2 font-serif text-xl leading-tight text-background">
              {offer.title}
            </span>
          </div>
        )}
        {offer.discount_pct != null && (
          <span className="absolute left-3 top-3 rounded-full bg-brand px-2.5 py-1 font-mono text-[11px] font-semibold text-brand-foreground">
            −{offer.discount_pct}%
          </span>
        )}
      </div>

      <div className="space-y-1.5 p-3">
        <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
          {[
            OFFER_TYPE_LABELS[offer.offer_type] ?? offer.offer_type,
            offer.ends_at
              ? `jusqu'au ${new Date(offer.ends_at).toLocaleDateString()}`
              : "sans date de fin",
          ].join(" · ")}
        </p>
        <span className="block font-serif text-xl leading-tight tracking-tight">
          {offer.title}
        </span>
        {offer.price_cents != null && (
          <p className="flex flex-wrap items-baseline gap-x-1.5 text-sm">
            {memberCents != null ? (
              <>
                <s className="text-muted-foreground">
                  {formatPrice(offer.price_cents)}
                </s>
                <strong className="font-serif text-lg">
                  {formatPrice(memberCents)}
                </strong>
                <span className="text-xs text-muted-foreground">
                  pour les abonné·es
                </span>
              </>
            ) : (
              <strong className="font-serif text-lg">
                {formatPrice(offer.price_cents)}
              </strong>
            )}
          </p>
        )}
        {offer.gift_text && (
          <p className="flex items-center gap-1.5 text-sm text-brand-ink">
            <Gift className="size-3.5 shrink-0" />
            {offer.gift_text}
          </p>
        )}
        {offer.publisher_name && (
          <p className="text-xs text-muted-foreground">
            Par {offer.publisher_name}
          </p>
        )}
        {offer.affiliate_url && (
          <Button asChild size="sm" variant="outline" className="mt-1">
            <a
              href={offer.affiliate_url}
              target="_blank"
              rel="noopener noreferrer nofollow"
            >
              Y aller <ExternalLink className="ml-1.5 size-3.5" />
            </a>
          </Button>
        )}
      </div>
    </Card>
  );
}
