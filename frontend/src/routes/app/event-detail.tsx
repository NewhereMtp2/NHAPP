import { ExternalLink, Users } from "lucide-react";
import { useState } from "react";
import { useParams } from "react-router";
import { toast } from "sonner";

import { PhotoViewer } from "@/components/events/photo-viewer";
import { TicketCheckoutDialog } from "@/components/events/ticket-checkout-dialog";
import { PublisherBadge } from "@/components/publisher-badge";
import { BackLink } from "@/components/ui/back-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Switch } from "@/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { MatchingFormDialog } from "@/components/matching/matching-form-dialog";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import { googleMapsUrl } from "@/lib/maps";
import { memberPriceCents } from "@/lib/pricing";
import {
  type MyRegistration,
  useBuyOccurrenceTicket,
  useCancelRegistration,
  useEventDetail,
  useIsPremium,
  useMyRegistrations,
  useRegisterToOccurrence,
  useSetMatchable,
} from "@/lib/queries";
import { useFormat } from "@/lib/use-format";
import { useVocabulary } from "@/lib/use-vocabulary";
import { DocumentLinks } from "@/components/legal/partner-documents";

// Member event "show" page (ADR-067): full event + per-occurrence register/buy/cancel and the
// per-date matching opt-in. Reached from the event cards; resolves the date the user picks
// (instead of defaulting to the first upcoming occurrence).
export default function EventDetailRoute() {
  const { slug = "" } = useParams();
  const { locale, t } = useTranslation();
  const f = useFormat();
  const vocab = useVocabulary();
  const isPremium = useIsPremium();
  // The page shows in the member's language (ADR-022). No per-event switch: the language is the
  // account's, changed from the profile only (ADR-090).
  const event = useEventDetail(slug, locale);
  const registrations = useMyRegistrations();
  const register = useRegisterToOccurrence();
  const buy = useBuyOccurrenceTicket();
  const cancel = useCancelRegistration();
  const matchable = useSetMatchable();
  const [matchingFor, setMatchingFor] = useState<string | null>(null);
  const busy = register.isPending || buy.isPending || cancel.isPending;
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  // The occurrence awaiting checkout — the promo-code step sits between the button and Stripe.
  const [buying, setBuying] = useState<string | null>(null);

  const regByOcc = new Map<string, MyRegistration>(
    (registrations.data ?? []).map((r) => [r.occurrence_id, r]),
  );

  if (event.isLoading)
    return (
      <p className="text-sm text-muted-foreground">{t("state.loading")}</p>
    );
  if (event.error || !event.data)
    return (
      <div className="space-y-3">
        <p className="text-sm text-destructive">
          {event.error ? errorMessage(event.error) : t("event.detail.notFound")}
        </p>
        <BackLink />
      </div>
    );

  const e = event.data;
  // Cover first, then the rest — drives the hero banner + the gallery strip.
  const gallery = [...e.images].sort(
    (a, b) => Number(b.is_cover) - Number(a.is_cover),
  );
  const cover = gallery[0];
  const priceLabel = e.is_free
    ? t("price.free")
    : f.price(e.price_cents, e.currency);
  // What a buyer pays right now, early-bird included (ADR-085); `price_cents` stays the standard
  // price, so the member discount stacks on top of the presale rather than replacing it.
  const facialCents = e.effective_price_cents ?? e.price_cents;
  const presale =
    !e.is_free &&
    facialCents != null &&
    e.price_cents != null &&
    facialCents < e.price_cents;
  // Member price = Premium only (ADR-090); a free-tier member is shown it as the saving to come.
  const memberCents = e.is_free
    ? null
    : (e.member_price_cents ??
      memberPriceCents(facialCents, e.member_discount_pct));
  const payCents = (isPremium ? memberCents : null) ?? facialCents;
  const premiumSaving =
    !isPremium && memberCents != null && facialCents != null
      ? facialCents - memberCents
      : 0;
  const struck =
    !e.is_free &&
    payCents != null &&
    e.price_cents != null &&
    payCents < e.price_cents;
  // Social proof + the differentiator in one line: an outsider can't tell from this page that
  // attending opens connections afterwards (client audit 2026-08-17).
  const totalRegistered = e.occurrences.reduce(
    (n, o) => n + (o.participant_count ?? 0),
    0,
  );

  function doRegister(occId: string) {
    register.mutate(occId, {
      onSuccess: () =>
        toast.success(t("event.toast.registered", { title: e.title })),
      onError: (err) => toast.error(errorMessage(err)),
    });
  }
  function doBuy(occId: string) {
    setBuying(occId);
  }
  function doCancel(occId: string) {
    cancel.mutate(occId, {
      onSuccess: () =>
        toast.success(t("event.toast.cancelled", { title: e.title })),
      onError: (err) => toast.error(errorMessage(err)),
    });
  }
  function toggleMatchable(occId: string, optIn: boolean) {
    // Turning it on goes through the B-5 form (ADR-095); turning it off is immediate.
    if (optIn) {
      setMatchingFor(occId);
      return;
    }
    matchable.mutate(
      { occurrenceId: occId, optIn },
      { onError: (err) => toast.error(errorMessage(err)) },
    );
  }

  return (
    <div className="space-y-6" data-testid="event-detail">
      <BackLink />
      <MatchingFormDialog
        occurrenceId={matchingFor ?? ""}
        open={matchingFor !== null}
        onOpenChange={(o) => !o && setMatchingFor(null)}
      />

      <Card className="overflow-hidden">
        {cover ? (
          <button
            type="button"
            className="group relative block h-56 w-full sm:h-72"
            onClick={() => setViewerIndex(0)}
            aria-label={t("event.detail.enlargePhoto")}
          >
            <img
              src={cover.url}
              alt={e.title}
              className="h-full w-full bg-gradient-to-br from-brand to-brand-strong object-cover transition group-hover:brightness-95"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-foreground/60 via-foreground/10 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-2 p-5">
              <h1 className="font-serif text-3xl leading-none text-background drop-shadow">
                {e.title}
              </h1>
              {e.is_featured && (
                <Badge className="border-transparent bg-brand text-background">
                  {t("event.card.featured")}
                </Badge>
              )}
            </div>
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2 px-5 pt-5">
            <h1 className="font-serif text-3xl leading-none">{e.title}</h1>
            {e.is_featured && (
              <Badge className="border-transparent bg-brand/15 text-brand-ink">
                {t("event.card.featured")}
              </Badge>
            )}
          </div>
        )}
        <div className="space-y-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <PublisherBadge
              publisher={e.publisher}
              curated={
                e.source_type === "scraper" && e.publisher.is_first_party
              }
            />
          </div>
          {e.publisher.languages && e.publisher.languages.length > 0 && (
            <p className="text-sm text-muted-foreground">
              <span aria-hidden>🗣️</span>{" "}
              {t("event.detail.organizerSpeaks", {
                languages: e.publisher.languages
                  .map((l) => vocab.label("lang", l))
                  .join(", "),
              })}
            </p>
          )}
          {/* The subscriber price leads and the facial price is struck through — the member
              benefit is a headline argument, not a footnote (client feedback 2026-07-25). */}
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            {struck ? (
              <>
                <span className="font-mono text-sm uppercase tracking-wide text-muted-foreground line-through">
                  {priceLabel}
                </span>
                <span className="font-serif text-2xl text-foreground">
                  {payCents === 0
                    ? t("price.memberFree")
                    : f.price(payCents, e.currency)}
                </span>
                {isPremium && memberCents != null && memberCents > 0 && (
                  <span className="rounded-full bg-brand px-2.5 py-1 font-mono text-[11px] uppercase tracking-wide text-brand-foreground">
                    {t("price.memberDiscount", {
                      pct: e.member_discount_pct ?? 0,
                    })}
                  </span>
                )}
                {(presale || e.current_tariff_name) && (
                  <span className="rounded-full bg-accent px-2.5 py-1 font-mono text-[11px] uppercase tracking-wide text-accent-foreground">
                    {/* A named tariff (ADR-102) says which price applies now. */}
                    {e.current_tariff_name ?? t("price.presale")}
                  </span>
                )}
              </>
            ) : (
              <span className="font-mono text-sm uppercase tracking-wide text-muted-foreground">
                {priceLabel}
              </span>
            )}
          </div>
          {premiumSaving > 0 && (
            <p className="inline-flex flex-wrap items-center gap-2 rounded-xl bg-premium/15 px-3 py-2 text-sm font-medium text-foreground">
              <span className="rounded-full bg-premium px-2 py-0.5 text-[11px] font-bold uppercase text-premium-foreground">
                {t("beta.premium.badge")}
              </span>
              {memberCents === 0
                ? t("price.memberFree")
                : t("beta.premium.price", {
                    price: f.price(memberCents, e.currency),
                  })}
              {" · "}
              {t("beta.premium.save", {
                amount: f.price(premiumSaving, e.currency),
              })}
            </p>
          )}
          {/* The deadline, spelled out: a presale price with no visible end date is just a price. */}
          {presale && e.presale_until && (
            <p className="text-xs text-muted-foreground">
              {t("price.presaleHint", {
                date: f.dateTimeLong(e.presale_until),
                price: f.price(e.price_cents, e.currency),
              })}
            </p>
          )}
          {totalRegistered > 0 && (
            <p className="flex items-center gap-1.5 text-sm text-brand-ink">
              <Users className="size-4 shrink-0" aria-hidden />
              {t("event.detail.connections", { count: totalRegistered })}
            </p>
          )}
          {gallery.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {gallery.map((img, i) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setViewerIndex(i)}
                  className="size-16 overflow-hidden rounded-md border"
                  aria-label={t("event.detail.viewPhoto", { n: i + 1 })}
                >
                  <img
                    src={img.url}
                    alt=""
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                </button>
              ))}
            </div>
          )}
          {/* An empty description is said out loud rather than left as a hole: the page that is
              supposed to make someone want to come was showing a title and a price and nothing
              else (client audit 2026-08-17). */}
          {e.description ? (
            <p className="whitespace-pre-line text-sm text-foreground/90">
              {e.description}
            </p>
          ) : (
            <p className="text-sm italic text-muted-foreground">
              {t("event.detail.noDescription")}
            </p>
          )}
          <DocumentLinks documents={e.documents} />
          {e.tags && e.tags.length > 0 && (
            <ul className="flex flex-wrap gap-1.5" aria-label="Keywords">
              {e.tags.map((tag) => (
                <li
                  key={tag}
                  className="rounded-full bg-secondary px-2.5 py-0.5 text-xs text-muted-foreground"
                >
                  #{tag}
                </li>
              ))}
            </ul>
          )}
          {(e.venue_name || e.address) && (
            <a
              href={googleMapsUrl(e.address || e.venue_name || "")}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-sm text-brand-ink underline-offset-4 hover:underline"
            >
              <span aria-hidden>📍</span>
              {[e.venue_name, e.address].filter(Boolean).join(" — ")}
            </a>
          )}
          {/* The organizer's own terms, before the member pays: the contract for an event is
              theirs, not NewHere's (client feedback 2026-08-17, ADR-085). */}
          {e.publisher.terms && (
            <Collapsible>
              <CollapsibleTrigger className="text-sm text-brand-ink underline underline-offset-4">
                {t("publisher.termsRead")} —{" "}
                {t("publisher.terms", { name: e.publisher.name })}
              </CollapsibleTrigger>
              <CollapsibleContent>
                <p className="mt-2 whitespace-pre-line rounded-md bg-secondary/50 p-3 text-xs text-muted-foreground">
                  {e.publisher.terms}
                </p>
              </CollapsibleContent>
            </Collapsible>
          )}
          {/* Ingested events are only summarized here; the origin page stays authoritative. */}
          {e.source_url && (
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">
                {t("event.detail.sourceNotice")}
              </p>
              <a
                href={e.source_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-sm text-brand-ink underline-offset-4 hover:underline"
              >
                <ExternalLink className="size-4" aria-hidden />
                {t("event.detail.viewOnOrganizer")}
              </a>
            </div>
          )}
        </div>
      </Card>

      <PhotoViewer
        images={gallery}
        openIndex={viewerIndex}
        onClose={() => setViewerIndex(null)}
      />

      <TicketCheckoutDialog
        target={
          buying
            ? {
                title: e.title,
                priceCents: facialCents,
                memberDiscountPct: isPremium ? e.member_discount_pct : null,
                currency: e.currency,
              }
            : null
        }
        pending={buy.isPending}
        onClose={() => setBuying(null)}
        onConfirm={(promoCode) => {
          if (!buying) return;
          buy.mutate(
            { occurrenceId: buying, promoCode },
            {
              onSuccess: () => setBuying(null),
              onError: (err) => toast.error(errorMessage(err)),
            },
          );
        }}
      />

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">{t("event.detail.dates")}</h2>
        {e.occurrences.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {t("event.detail.noUpcoming")}
          </p>
        )}
        {e.occurrences.map((o) => {
          const reg = regByOcc.get(o.id);
          return (
            <Card key={o.id} className="space-y-2 p-3 text-sm shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-medium">
                    {f.range(o.start_at, o.end_at)}
                  </div>
                  <div className="text-muted-foreground">
                    {o.is_sold_out
                      ? t("event.detail.soldOut")
                      : o.seats_remaining != null
                        ? t("count.seatsLeft", { count: o.seats_remaining })
                        : t("event.detail.unlimitedSeats")}
                  </div>
                </div>
                {/* Scraped events are someone else's: NewHere holds no seats (ADR-036). */}
                {e.source_type === "scraper" ? (
                  e.source_url ? (
                    <Button asChild size="sm" variant="outline">
                      <a href={e.source_url} target="_blank" rel="noreferrer">
                        {t("event.detail.registerOnOrganizer")}
                      </a>
                    </Button>
                  ) : null
                ) : reg ? (
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">
                      {t("event.card.registered")}
                    </Badge>
                    {reg.access === "free" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => doCancel(o.id)}
                      >
                        {t("action.cancel")}
                      </Button>
                    )}
                  </div>
                ) : o.is_sold_out ? (
                  <Button size="sm" disabled>
                    {t("event.detail.soldOut")}
                  </Button>
                ) : e.is_free ? (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => doRegister(o.id)}
                  >
                    {t("event.card.register")}
                  </Button>
                ) : (
                  <Button size="sm" disabled={busy} onClick={() => doBuy(o.id)}>
                    {t("event.card.buy")}
                  </Button>
                )}
              </div>
              {reg && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <label className="flex w-fit cursor-help items-center gap-2 text-muted-foreground">
                      <Switch
                        checked={reg.is_matchable}
                        disabled={matchable.isPending}
                        onCheckedChange={(v) =>
                          toggleMatchable(o.id, v === true)
                        }
                        aria-label={t("event.detail.matchableForDate")}
                      />
                      {t("event.detail.matchableForDate")}
                    </label>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs">
                    {t("myEvents.matchableHint")}
                  </TooltipContent>
                </Tooltip>
              )}
            </Card>
          );
        })}
      </section>
    </div>
  );
}
