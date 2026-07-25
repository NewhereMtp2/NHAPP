import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { toast } from "sonner";

import { PhotoViewer } from "@/components/events/photo-viewer";
import { PublisherBadge } from "@/components/publisher-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useTranslation } from "@/i18n";
import { LANGUAGE_LABELS } from "@/lib/constants";
import { errorMessage } from "@/lib/errors";
import { googleMapsUrl } from "@/lib/maps";
import { formatPrice, memberPriceCents } from "@/lib/pricing";
import {
  type MyRegistration,
  useBuyOccurrenceTicket,
  useCancelRegistration,
  useEventDetail,
  useMyRegistrations,
  useRegisterToOccurrence,
  useSetMatchable,
} from "@/lib/queries";

// Member event "show" page (ADR-067): full event + per-occurrence register/buy/cancel and the
// per-date matching opt-in. Reached from the event cards; resolves the date the user picks
// (instead of defaulting to the first upcoming occurrence).
const LOCALES = [
  { value: "fr", label: "FR" },
  { value: "en", label: "EN" },
  { value: "es", label: "ES" },
] as const;

export default function EventDetailRoute() {
  const { slug = "" } = useParams();
  const { locale: uiLocale } = useTranslation();
  // The page shows in the member's language by default (user.md / ADR-022); they can switch.
  const [locale, setLocale] = useState(uiLocale);
  const event = useEventDetail(slug, locale);
  const registrations = useMyRegistrations();
  const register = useRegisterToOccurrence();
  const buy = useBuyOccurrenceTicket();
  const cancel = useCancelRegistration();
  const matchable = useSetMatchable();
  const busy = register.isPending || buy.isPending || cancel.isPending;
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  const regByOcc = new Map<string, MyRegistration>(
    (registrations.data ?? []).map((r) => [r.occurrence_id, r]),
  );

  if (event.isLoading)
    return <p className="text-sm text-muted-foreground">Chargement…</p>;
  if (event.error || !event.data)
    return (
      <div className="space-y-3">
        <p className="text-sm text-destructive">
          {event.error ? errorMessage(event.error) : "Événement introuvable."}
        </p>
        <Link to="/app" className="text-sm text-brand-ink hover:underline">
          ← Découvrir
        </Link>
      </div>
    );

  const e = event.data;
  // Cover first, then the rest — drives the hero banner + the gallery strip.
  const gallery = [...e.images].sort(
    (a, b) => Number(b.is_cover) - Number(a.is_cover),
  );
  const cover = gallery[0];
  const priceLabel = e.is_free ? "Gratuit" : formatPrice(e.price_cents, e.currency);
  const memberCents = e.is_free
    ? null
    : memberPriceCents(e.price_cents, e.member_discount_pct);

  function doRegister(occId: string) {
    register.mutate(occId, {
      onSuccess: () => toast.success(`Inscription confirmée : ${e.title}.`),
      onError: (err) => toast.error(errorMessage(err)),
    });
  }
  function doBuy(occId: string) {
    buy.mutate(occId, { onError: (err) => toast.error(errorMessage(err)) });
  }
  function doCancel(occId: string) {
    cancel.mutate(occId, {
      onSuccess: () => toast.success("Inscription annulée."),
      onError: (err) => toast.error(errorMessage(err)),
    });
  }
  function toggleMatchable(occId: string, optIn: boolean) {
    matchable.mutate(
      { occurrenceId: occId, optIn },
      { onError: (err) => toast.error(errorMessage(err)) },
    );
  }

  return (
    <div className="space-y-6" data-testid="event-detail">
      <Link to="/app" className="text-sm text-brand-ink hover:underline">
        ← Découvrir
      </Link>

      <Card className="overflow-hidden">
        {cover ? (
          <button
            type="button"
            className="group relative block h-56 w-full sm:h-72"
            onClick={() => setViewerIndex(0)}
            aria-label="Agrandir la photo"
          >
            <img
              src={cover.url}
              alt=""
              className="h-full w-full object-cover transition group-hover:brightness-95"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-foreground/60 via-foreground/10 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-2 p-5">
              <h1 className="font-serif text-3xl leading-none text-background drop-shadow">
                {e.title}
              </h1>
              {e.is_featured && (
                <Badge className="border-transparent bg-brand text-background">
                  À la une
                </Badge>
              )}
            </div>
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2 px-5 pt-5">
            <h1 className="font-serif text-3xl leading-none">{e.title}</h1>
            {e.is_featured && (
              <Badge className="border-transparent bg-brand/15 text-brand-ink">
                À la une
              </Badge>
            )}
          </div>
        )}
        <div className="space-y-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <PublisherBadge
              publisher={e.publisher}
              curated={e.source_type === "scraper" && e.publisher.is_first_party}
            />
            <div className="inline-flex overflow-hidden rounded-md border">
              {LOCALES.map((l) => (
                <button
                  key={l.value}
                  type="button"
                  onClick={() => setLocale(l.value)}
                  className={
                    "px-2 py-0.5 text-xs font-medium " +
                    (l.value === locale
                      ? "bg-primary text-primary-foreground"
                      : "bg-background hover:bg-secondary")
                  }
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
          {e.publisher.languages && e.publisher.languages.length > 0 && (
            <p className="text-sm text-muted-foreground">
              <span aria-hidden>🗣️</span> Organisateur parlant{" "}
              {e.publisher.languages
                .map((l) => LANGUAGE_LABELS[l] ?? l)
                .join(", ")}
            </p>
          )}
          {/* The subscriber price leads and the facial price is struck through — the member
              benefit is a headline argument, not a footnote (client feedback 2026-07-25). */}
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            {memberCents != null ? (
              <>
                <span className="font-mono text-sm uppercase tracking-wide text-muted-foreground line-through">
                  {priceLabel}
                </span>
                <span className="font-serif text-2xl text-foreground">
                  {formatPrice(memberCents, e.currency)}
                </span>
                <span className="rounded-full bg-brand px-2.5 py-1 font-mono text-[11px] uppercase tracking-wide text-brand-foreground">
                  −{e.member_discount_pct}% abonné·es
                </span>
              </>
            ) : (
              <span className="font-mono text-sm uppercase tracking-wide text-muted-foreground">
                {priceLabel}
              </span>
            )}
          </div>
          {gallery.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {gallery.map((img, i) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setViewerIndex(i)}
                  className="size-16 overflow-hidden rounded-md border"
                  aria-label={`Voir la photo ${i + 1}`}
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
          {e.description && (
            <p className="whitespace-pre-line text-sm text-foreground/90">
              {e.description}
            </p>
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
          {/* Ingested events are only summarized here; the origin page stays authoritative. */}
          {e.source_url && (
            <div>
              <a
                href={e.source_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-sm text-brand-ink underline-offset-4 hover:underline"
              >
                <ExternalLink className="size-4" aria-hidden />
                Voir l'événement sur le site de l'organisateur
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

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Dates</h2>
        {e.occurrences.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Plus aucune date à venir pour cet événement.
          </p>
        )}
        {e.occurrences.map((o) => {
          const reg = regByOcc.get(o.id);
          return (
            <Card key={o.id} className="space-y-2 p-3 text-sm shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-medium">
                    {new Date(o.start_at).toLocaleString()}
                  </div>
                  <div className="text-muted-foreground">
                    {o.is_sold_out
                      ? "Complet"
                      : o.seats_remaining != null
                        ? `${o.seats_remaining} places restantes`
                        : "Places illimitées"}
                  </div>
                </div>
                {/* Scraped events are someone else's: NewHere holds no seats (ADR-036). */}
                {e.source_type === "scraper" ? (
                  e.source_url ? (
                    <Button asChild size="sm" variant="outline">
                      <a href={e.source_url} target="_blank" rel="noreferrer">
                        S'inscrire sur le site de l'organisateur
                      </a>
                    </Button>
                  ) : null
                ) : reg ? (
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">Inscrit ✓</Badge>
                    {reg.access === "free" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => doCancel(o.id)}
                      >
                        Annuler
                      </Button>
                    )}
                  </div>
                ) : o.is_sold_out ? (
                  <Button size="sm" disabled>
                    Complet
                  </Button>
                ) : e.is_free ? (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => doRegister(o.id)}
                  >
                    S'inscrire
                  </Button>
                ) : (
                  <Button size="sm" disabled={busy} onClick={() => doBuy(o.id)}>
                    Acheter (test)
                  </Button>
                )}
              </div>
              {reg && (
                <label className="flex items-center gap-2 text-muted-foreground">
                  <Switch
                    checked={reg.is_matchable}
                    disabled={matchable.isPending}
                    onCheckedChange={(v) => toggleMatchable(o.id, v === true)}
                    aria-label="Apparaître dans les rencontres pour cette date"
                  />
                  Apparaître dans les rencontres pour cette date
                </label>
              )}
            </Card>
          );
        })}
      </section>
    </div>
  );
}
