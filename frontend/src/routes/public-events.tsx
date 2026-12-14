import { useState } from "react";
import { Link } from "react-router";

import {
  EmbedEmpty,
  EmbedFrame,
  EmbedPager,
  embedLang,
} from "@/components/public/embed";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select-field";
import { Skeleton } from "@/components/ui/skeleton";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import { memberPriceCents } from "@/lib/pricing";
import {
  type PublicEventCard,
  usePublicCategories,
  usePublicEvents,
} from "@/lib/queries";
import { useCategoryLabel } from "@/lib/use-category-label";
import { useFormat } from "@/lib/use-format";

const PAGE_SIZE = 12;

// Embeddable upcoming-events list for the corporate site (ADR-077). Unauthenticated: everything
// here must work with no session, inside an iframe. Registration still happens on the per-event
// widget (/public/events/:slug), which this list links to.
export default function PublicEventsWidget() {
  const { t } = useTranslation();
  const categoryLabel = useCategoryLabel();
  const [offset, setOffset] = useState(0);
  const [category, setCategory] = useState("all");
  const [price, setPrice] = useState("all");
  const [q, setQ] = useState("");

  const categories = usePublicCategories();
  const page = usePublicEvents(
    {
      category: category === "all" ? undefined : category,
      isFree: price === "all" ? undefined : price === "free",
      q,
    },
    PAGE_SIZE,
    offset,
  );

  // Any filter change restarts paging: keeping an offset from a longer result set would land
  // the visitor on an empty page.
  function filter(apply: () => void) {
    apply();
    setOffset(0);
  }

  const items = page.data?.items ?? [];

  return (
    <EmbedFrame
      title={t("public.events.title")}
      intro={t("public.events.intro")}
    >
      <div className="flex flex-wrap items-end gap-2">
        <Input
          value={q}
          onChange={(e) => filter(() => setQ(e.target.value))}
          placeholder={t("public.search")}
          aria-label={t("public.search")}
          className="max-w-xs"
        />
        <SelectField
          name="category"
          ariaLabel={t("field.category")}
          defaultValue="all"
          onValueChange={(v) => filter(() => setCategory(v))}
          options={[
            { value: "all", label: t("public.allCategories") },
            ...(categories.data ?? []).map((c) => ({
              value: c.slug,
              label: categoryLabel(c.slug),
            })),
          ]}
        />
        <SelectField
          name="price"
          ariaLabel={t("finder.price")}
          defaultValue="all"
          onValueChange={(v) => filter(() => setPrice(v))}
          options={[
            { value: "all", label: t("public.allPrices") },
            { value: "free", label: t("finder.price.free") },
            { value: "paid", label: t("finder.price.paid") },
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
            <Skeleton key={i} className="h-64 w-full rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmbedEmpty message={t("public.empty")} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((e) => (
            <PublicEventTile key={e.slug} event={e} />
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

function PublicEventTile({ event }: { event: PublicEventCard }) {
  const { t } = useTranslation();
  const f = useFormat();
  const memberCents = event.is_free
    ? null
    : memberPriceCents(event.price_cents, event.member_discount_pct);
  const priceLabel = event.is_free
    ? t("price.free")
    : f.price(event.price_cents, event.currency);
  const date = event.next_occurrence_start
    ? f.dateTime(event.next_occurrence_start)
    : null;

  return (
    <Card className="overflow-hidden shadow-sm transition hover:shadow-md">
      <Link
        to={eventHref(event.slug)}
        className="relative block h-40 w-full"
        aria-label={t("event.card.viewAria", { title: event.title })}
      >
        {event.cover_url ? (
          <img
            src={event.cover_url}
            alt={event.title}
            className="h-full w-full bg-gradient-to-br from-brand to-brand-strong object-cover"
            loading="lazy"
            width={640}
            height={320}
          />
        ) : (
          <div className="flex h-full w-full items-end bg-gradient-to-br from-brand to-brand-strong p-3">
            <span className="line-clamp-2 font-serif text-xl leading-tight text-background">
              {event.title}
            </span>
          </div>
        )}
        <span className="absolute right-3 top-3 rounded-full bg-foreground/55 px-2.5 py-1 font-mono text-[11px] text-background backdrop-blur-sm">
          {priceLabel}
        </span>
      </Link>

      <div className="space-y-1.5 p-3">
        <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
          {[date, event.venue_name].filter(Boolean).join(" · ")}
        </p>
        <Link
          to={eventHref(event.slug)}
          className="block font-serif text-xl leading-tight tracking-tight hover:underline"
        >
          {event.title}
        </Link>
        {/* The whole point of carrying the facial price out here: showing a non-member what a
            membership would save them (ADR-075). */}
        {memberCents != null && (
          <p className="text-sm">
            <span className="rounded-full bg-brand px-2 py-0.5 font-mono text-[11px] uppercase tracking-wide text-brand-foreground">
              {memberCents === 0
                ? t("price.memberFree")
                : t("price.memberDiscount", {
                    pct: event.member_discount_pct ?? 0,
                  })}
            </span>{" "}
            <span className="text-muted-foreground">
              {t("public.memberPriceIs", {
                price: f.price(memberCents, event.currency),
              })}
            </span>
          </p>
        )}
        {event.publisher_name && (
          <p className="text-xs text-muted-foreground">
            {t("public.by", { name: event.publisher_name })}
          </p>
        )}
      </div>
    </Card>
  );
}

/** The per-event widget keeps the embed's language (ADR-100). */
function eventHref(slug: string): string {
  const lang = embedLang();
  return `/public/events/${slug}${lang ? `?lang=${lang}` : ""}`;
}
