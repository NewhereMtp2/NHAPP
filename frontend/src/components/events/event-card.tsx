import { CalendarDays, ExternalLink } from "lucide-react";
import { Link } from "react-router";

import { PublisherBadge } from "@/components/publisher-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useTranslation } from "@/i18n";
import { useCategoryLabel } from "@/lib/use-category-label";
import { useFormat } from "@/lib/use-format";
import { memberPriceCents } from "@/lib/pricing";
import { type EventSummary, useIsPremium } from "@/lib/queries";

// Member-facing event card (browse + register + view). Photo-forward, editorial (Boulevard,
// ADR-063): a big cover with floating price/featured pills, a mono date·category kicker and a
// serif title — the magazine look from the client mockup.
export function EventCard({
  event,
  registered,
  busy,
  onRegister,
  onBuy,
}: {
  event: EventSummary;
  registered: boolean;
  busy: boolean;
  onRegister: (event: EventSummary) => void;
  onBuy: (event: EventSummary) => void;
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const categoryLabel = useCategoryLabel();
  // `effective_price_cents` is what a buyer pays right now — early-bird included (ADR-085);
  // `price_cents` stays the standard price so it can be struck through.
  const facialCents = event.effective_price_cents ?? event.price_cents;
  const presale =
    !event.is_free &&
    facialCents != null &&
    event.price_cents != null &&
    facialCents < event.price_cents;
  const isPremium = useIsPremium();
  // Member price = Premium only (ADR-090). A free-tier member pays the facial price and sees the
  // Premium price as a teaser pill instead, so the saving reads while browsing.
  const memberCents = event.is_free
    ? null
    : (event.member_price_cents ??
      memberPriceCents(facialCents, event.member_discount_pct));
  const payCents = (isPremium ? memberCents : null) ?? facialCents;
  const priceLabel = event.is_free
    ? t("price.free")
    : f.price(event.price_cents, "eur");
  const struck =
    !event.is_free &&
    payCents != null &&
    event.price_cents != null &&
    payCents < event.price_cents;
  const noDate = !event.next_occurrence_start;
  const kicker = [
    event.next_occurrence_start
      ? f.dateTime(event.next_occurrence_start)
      : t("event.card.noDateLeft"),
    event.primary_category_slug && categoryLabel(event.primary_category_slug),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Card className="overflow-hidden shadow-sm transition hover:shadow-md">
      <Link
        to={`/app/events/${event.slug}`}
        className="relative block h-44 w-full"
        aria-label={t("event.card.viewAria", { title: event.title })}
      >
        {event.cover_url ? (
          <img
            src={event.cover_url}
            // The title, not an empty alt: when the image 404s (and staging's did, en masse)
            // the card still says what it is instead of showing a broken-image glyph.
            alt={event.title}
            // The brand gradient sits under the image, so a slow load reads as a designed
            // placeholder rather than a white hole — the box never resizes either way.
            className="h-full w-full bg-gradient-to-br from-brand to-brand-strong object-cover"
            loading="lazy"
            width={640}
            height={352}
          />
        ) : (
          <div className="flex h-full w-full items-end bg-gradient-to-br from-brand to-brand-strong p-3">
            <span className="line-clamp-2 font-serif text-xl leading-tight text-background">
              {event.title}
            </span>
          </div>
        )}
        {/* floating pills */}
        {event.is_featured && (
          <span className="absolute left-3 top-3 rounded-full bg-background/90 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wide text-brand-ink">
            {t("event.card.featured")}
          </span>
        )}
        {/* Price pill — with a discount, the facial price is struck through and the subscriber
            price leads, so the member benefit reads at a glance while browsing. */}
        <span className="absolute right-3 top-3 rounded-full bg-foreground/55 px-2.5 py-1 font-mono text-[11px] text-background backdrop-blur-sm">
          {struck ? (
            <>
              <s className="opacity-70">{priceLabel}</s>{" "}
              {f.price(payCents, "eur")}
            </>
          ) : (
            priceLabel
          )}
        </span>
        {/* A discount on something nobody can book any more is noise, so the pill follows the
            bookability of the card, not just the presence of a percentage. */}
        {event.member_discount_pct && !noDate ? (
          isPremium ? (
            <span className="absolute right-3 top-10 rounded-full bg-brand px-2.5 py-1 font-mono text-[10px] uppercase tracking-wide text-brand-foreground">
              {memberCents === 0
                ? t("price.memberFree")
                : t("price.memberDiscount", { pct: event.member_discount_pct })}
            </span>
          ) : (
            <span className="absolute right-3 top-10 rounded-full bg-premium px-2.5 py-1 text-[11px] font-bold text-premium-foreground">
              {t("beta.premium.price", {
                price:
                  memberCents === 0
                    ? t("price.memberFree")
                    : f.price(memberCents, "eur"),
              })}
            </span>
          )
        ) : null}
        {/* Early-bird: the deadline is the whole point of the price, so it rides with it. */}
        {presale && !noDate && event.presale_until ? (
          <span
            className={`absolute right-3 rounded-full bg-accent px-2.5 py-1 font-mono text-[10px] uppercase tracking-wide text-accent-foreground ${
              event.member_discount_pct ? "top-[4.25rem]" : "top-10"
            }`}
          >
            {t("price.presaleUntil", { date: f.date(event.presale_until) })}
          </span>
        ) : null}
        {registered && (
          <span className="absolute bottom-3 left-3 rounded-full bg-background/90 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wide text-foreground">
            {t("event.card.registered")}
          </span>
        )}
      </Link>

      <div className="space-y-1.5 p-3">
        <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
          {kicker}
        </p>
        <Link
          to={`/app/events/${event.slug}`}
          className="block font-serif text-xl leading-tight tracking-tight hover:underline"
        >
          {event.title}
        </Link>
        <PublisherBadge
          publisher={event.publisher}
          curated={
            event.source_type === "scraper" && event.publisher.is_first_party
          }
        />
      </div>

      <div className="flex items-center justify-end gap-2 border-t bg-secondary/30 px-3 py-2">
        <Button asChild size="sm" variant="ghost">
          <Link to={`/app/events/${event.slug}`}>
            <CalendarDays className="mr-1.5 size-4" /> {t("event.card.view")}
          </Link>
        </Button>
        {/* Scraped events are someone else's: NewHere has no seats to give (ADR-036), so the
            card points at the organizer instead of pretending to sell a place. */}
        {event.source_type === "scraper" ? (
          event.source_url ? (
            <Button asChild size="sm" variant="secondary">
              <a
                href={event.source_url}
                target="_blank"
                rel="noreferrer noopener"
              >
                <ExternalLink className="mr-1.5 size-4" />
                {t("event.card.organizerPage")}
              </a>
            </Button>
          ) : null
        ) : registered ? (
          <Button size="sm" variant="secondary" disabled>
            {t("event.card.registered")}
          </Button>
        ) : noDate ? (
          <Button size="sm" disabled>
            {t("event.card.unavailable")}
          </Button>
        ) : event.is_free ? (
          <Button size="sm" disabled={busy} onClick={() => onRegister(event)}>
            {t("event.card.register")}
          </Button>
        ) : (
          <Button size="sm" disabled={busy} onClick={() => onBuy(event)}>
            {t("event.card.buy")}
          </Button>
        )}
      </div>
    </Card>
  );
}
