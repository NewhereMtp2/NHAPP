import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";

import { ConsentFields } from "@/components/auth/passwordless";
import { ActivationBlock } from "@/components/public/activation-block";
import {
  embedLang,
  useEmbedAutoHeight,
  useEmbedLanguage,
} from "@/components/public/embed";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useTranslation } from "@/i18n";
import { track } from "@/lib/analytics";
import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";
import { errorMessage } from "@/lib/errors";
import { googleMapsUrl } from "@/lib/maps";
import { parkGuestForm, parkedGuestForm, partnerRef } from "@/lib/partner-ref";
import {
  usePublicCheckout,
  usePublicOrder,
  usePublicRegister,
  usePublicWaitlist,
} from "@/lib/queries";
import { useFormat } from "@/lib/use-format";
import type { Route } from "./+types/public-event";
import { DocumentLinks } from "@/components/legal/partner-documents";

// Public event page (ADR-017), co-branded for porte B (ADR-093): partner first, « Réservation via
// New Here », guest purchase with 18+ + CGV, waitlist when full, and the B-3 confirmation with the
// activation offer after the Stripe return (`?checkout=success&order=…`).
type PublicEvent = Schemas["PublicEventDetail"];

export async function clientLoader({
  params,
  request,
}: Route.ClientLoaderArgs) {
  const lang = embedLang(new URL(request.url).search);
  const qs = lang ? `?lang=${lang}` : "";
  return apiFetch<PublicEvent>(`/public/events/${params.slug}${qs}`);
}

export default function PublicEventWidget({
  loaderData,
}: Route.ComponentProps) {
  const { t, locale } = useTranslation();
  const f = useFormat();
  useEmbedAutoHeight();
  useEmbedLanguage();
  const event = loaderData;
  const [params] = useSearchParams();
  const checkoutState = params.get("checkout");
  const orderId = checkoutState === "success" ? params.get("order") : null;
  // A refused/cancelled payment comes back here with the form data kept (B-2).
  const parked = checkoutState === "cancelled" ? parkedGuestForm() : null;
  const [ref] = useState(() => partnerRef());
  const [selected, setSelected] = useState<string | null>(
    parked?.occurrenceId ?? null,
  );
  const [consent, setConsent] = useState({ adult: false, terms: false });
  const [matchOpt, setMatchOpt] = useState(parked?.match_opt_in ?? false);
  const [matchConsent, setMatchConsent] = useState(false);
  const [freeDone, setFreeDone] = useState<{ email: string } | null>(null);
  const registerMut = usePublicRegister();
  const checkoutMut = usePublicCheckout();
  const action = event.is_free ? registerMut : checkoutMut;
  const error = action.error ? errorMessage(action.error) : null;

  useEffect(() => {
    track("partner_page_viewed", {
      partner_ref: ref,
      offer_type: "event",
      slug: event.slug,
    });
  }, [ref, event.slug]);

  function submit(form: HTMLFormElement) {
    if (!selected) return;
    const data = new FormData(form);
    const input = {
      occurrenceId: selected,
      name: String(data.get("name")),
      email: String(data.get("email")),
      match_opt_in: matchOpt,
    };
    track("guest_checkout_started", {
      partner_ref: ref,
      price_cents: event.price_cents,
    });
    const body = {
      ...input,
      adult_confirmed: consent.adult,
      terms_accepted: consent.terms,
      matching_consent: matchOpt && matchConsent,
      locale,
      ref,
    };
    if (event.is_free) {
      registerMut.mutate(body, {
        onSuccess: () => setFreeDone({ email: input.email }),
      });
    } else {
      parkGuestForm(input);
      checkoutMut.mutate(body);
    }
  }

  const occurrence = event.occurrences.find((o) => o.id === selected);

  return (
    <main className="mx-auto max-w-lg space-y-4 p-6">
      {event.partner_name && (
        <div className="flex items-center gap-3">
          {event.partner_logo_url && (
            <img
              src={event.partner_logo_url}
              alt={event.partner_name}
              className="h-10 w-10 rounded-full object-cover"
              width={40}
              height={40}
            />
          )}
          <div>
            <p className="font-semibold">{event.partner_name}</p>
            <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground">
              {t("porteB.bookedVia")}
            </p>
          </div>
        </div>
      )}
      {event.cover_url && (
        <img
          src={event.cover_url}
          alt={event.title}
          className="h-48 w-full rounded-xl bg-gradient-to-br from-brand to-brand-strong object-cover"
          width={640}
          height={192}
        />
      )}
      <h1 className="font-serif text-3xl leading-tight">{event.title}</h1>

      {orderId && <GuestConfirmation orderId={orderId} />}
      {freeDone && (
        <Card className="space-y-3 p-4">
          <p className="font-semibold">{t("porteB.confirm.title")}</p>
          <p className="text-sm">
            {t("porteB.confirm.sent", { email: freeDone.email })}
          </p>
          <ActivationBlock email={freeDone.email} />
        </Card>
      )}

      {event.description && (
        <p className="whitespace-pre-line text-muted-foreground">
          {event.description}
        </p>
      )}
      <DocumentLinks documents={event.documents} />
      <p className="font-mono text-sm uppercase tracking-wide">
        {event.is_free
          ? t("price.free")
          : f.price(event.price_cents, event.currency)}
      </p>

      {(event.venue_name || event.address) && (
        <a
          href={googleMapsUrl(event.address || event.venue_name || "")}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-sm text-brand-ink underline-offset-4 hover:underline"
        >
          <span aria-hidden>📍</span>
          {[event.venue_name, event.address].filter(Boolean).join(" — ")}
        </a>
      )}

      <ul className="space-y-2">
        {event.occurrences.map((o) => (
          <li
            key={o.id}
            className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm"
          >
            <span className="space-y-0.5">
              <span className="block">{f.range(o.start_at, o.end_at)}</span>
              <span className="block text-xs text-muted-foreground">
                {o.participant_count > 0 &&
                  t("porteB.participants", { n: o.participant_count })}
                {o.participant_count > 0 && o.seats_remaining != null && " · "}
                {o.seats_remaining != null &&
                  !o.is_sold_out &&
                  t("porteB.seatsLeft", { n: o.seats_remaining })}
              </span>
            </span>
            <Button
              size="sm"
              variant={selected === o.id ? "default" : "outline"}
              onClick={() => setSelected(o.id)}
            >
              {o.is_sold_out
                ? t("event.detail.soldOut")
                : t("public.ticket.pickDate")}
            </Button>
          </li>
        ))}
      </ul>

      {!event.is_registerable && (
        <Card className="space-y-2 p-3 text-sm">
          <p className="text-muted-foreground">
            {t("public.ticket.organizerOnly")}
          </p>
          {event.source_url && (
            <Button asChild size="sm">
              <a href={event.source_url} target="_blank" rel="noreferrer">
                {t("public.ticket.organizerLink")}
              </a>
            </Button>
          )}
        </Card>
      )}

      {occurrence?.is_sold_out && (
        <WaitlistForm occurrenceId={occurrence.id} partnerRef={ref} />
      )}

      {event.is_registerable &&
        occurrence &&
        !occurrence.is_sold_out &&
        !freeDone &&
        !orderId && (
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              submit(e.currentTarget);
            }}
          >
            {parked && (
              <p className="text-sm text-destructive">
                {t("porteB.paymentRefused")}
              </p>
            )}
            <Input
              name="name"
              placeholder={t("porteB.firstName")}
              aria-label={t("porteB.firstName")}
              autoComplete="given-name"
              defaultValue={parked?.name}
              required
            />
            <Input
              name="email"
              type="email"
              placeholder={t("public.ticket.email")}
              aria-label={t("public.ticket.email")}
              autoComplete="email"
              defaultValue={parked?.email}
              required
            />
            <p className="text-xs text-muted-foreground">
              {t("public.ticket.emailHint")}
            </p>
            <Tooltip>
              <TooltipTrigger asChild>
                <Label
                  htmlFor="pub-match-opt-in"
                  className="flex w-fit cursor-help items-center gap-2 text-sm font-normal"
                >
                  <Checkbox
                    id="pub-match-opt-in"
                    checked={matchOpt}
                    onCheckedChange={(v) => setMatchOpt(v === true)}
                  />
                  {t("public.ticket.matchOptIn")}
                </Label>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">
                {t("public.ticket.matchOptInHint")}
              </TooltipContent>
            </Tooltip>
            {matchOpt && (
              <Label className="flex items-start gap-2 text-sm font-normal">
                <Checkbox
                  checked={matchConsent}
                  onCheckedChange={(v) => setMatchConsent(v === true)}
                  className="mt-0.5"
                />
                {t("matchingB3.consent")}
              </Label>
            )}
            <ConsentFields
              adult={consent.adult}
              terms={consent.terms}
              onChange={setConsent}
              sale
            />
            <Button
              type="submit"
              className="w-full"
              disabled={
                action.isPending ||
                !(consent.adult && consent.terms) ||
                (matchOpt && !matchConsent)
              }
            >
              {event.is_free ? t("porteB.book") : t("public.ticket.buy")}
            </Button>
            <p className="text-center text-xs">
              <Link
                to={`/login?next=${encodeURIComponent(`/app/events/${event.slug}`)}`}
                className="text-muted-foreground underline"
              >
                {t("porteB.haveAccount")}
              </Link>
            </p>
          </form>
        )}

      {error && <p className="text-sm text-destructive">{error}</p>}
    </main>
  );
}

function GuestConfirmation({ orderId }: { orderId: string }) {
  const { t } = useTranslation();
  const order = usePublicOrder(orderId);
  if (!order.data) return null;
  if (order.data.status === "pending") {
    return (
      <Card className="p-4 text-sm text-muted-foreground">
        {t("porteB.confirm.pending")}
      </Card>
    );
  }
  return (
    <Card className="space-y-3 p-4">
      <p className="font-semibold">{t("porteB.confirm.title")}</p>
      {order.data.has_account ? (
        <>
          <p className="text-sm">{t("porteB.confirm.onAccount")}</p>
          <Button asChild size="sm">
            <Link to="/app/registrations">{t("porteB.confirm.seeTicket")}</Link>
          </Button>
        </>
      ) : (
        <>
          {order.data.email && (
            <p className="text-sm">
              {t("porteB.confirm.sent", { email: order.data.email })}
            </p>
          )}
          <ActivationBlock email={order.data.email ?? ""} />
        </>
      )}
    </Card>
  );
}

function WaitlistForm({
  occurrenceId,
  partnerRef: ref,
}: {
  occurrenceId: string;
  partnerRef: string | null;
}) {
  const { t, locale } = useTranslation();
  const waitlist = usePublicWaitlist();
  if (waitlist.isSuccess) {
    return (
      <p className="rounded-md bg-success/10 p-3 text-sm text-success">
        {t("porteB.waitlist.done")}
      </p>
    );
  }
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        const email = String(new FormData(e.currentTarget).get("email") ?? "");
        waitlist.mutate({ occurrenceId, email, locale, ref });
      }}
    >
      <p className="text-sm font-medium">{t("porteB.waitlist.title")}</p>
      <Input
        name="email"
        type="email"
        required
        placeholder={t("public.ticket.email")}
        aria-label={t("public.ticket.email")}
      />
      <Button type="submit" variant="outline" disabled={waitlist.isPending}>
        {t("porteB.waitlist.submit")}
      </Button>
      {waitlist.error && (
        <p className="text-sm text-destructive">
          {errorMessage(waitlist.error)}
        </p>
      )}
    </form>
  );
}
