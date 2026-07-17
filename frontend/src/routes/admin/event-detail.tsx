import { useState } from "react";
import { Link, useParams } from "react-router";

import { toast } from "sonner";

import { EventTranslationsEditor } from "@/components/events/event-translations-editor";
import { PublisherBadge } from "@/components/publisher-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PersonLink } from "@/components/ui/person-link";
import { type Column, ResponsiveTable } from "@/components/ui/responsive-table";
import { SelectField } from "@/components/ui/select-field";
import { UserAvatar } from "@/components/ui/user-avatar";
import { errorMessage } from "@/lib/errors";
import { googleMapsUrl } from "@/lib/maps";
import {
  type Attendee,
  type EventRevenueRow,
  useCreateAdminPromo,
  useEventDetail,
  useEventOrders,
  useEventRevenue,
  useOccurrenceManage,
} from "@/lib/queries";

const euros = (cents: number) => `${(cents / 100).toFixed(2)} €`;

type Occ = {
  id: string;
  start_at: string;
  capacity: number | null;
  participant_count: number;
  status: string;
};

// Admin event "show" page (ADR-067): event header + aggregate stats + a per-occurrence table
// (capacity, registered, revenue) and the attendee list for the selected date. Actions (QR, mark
// attendance, cancel a date, prompts) live on the dedicated /occurrence/:id/checkin screen — linked
// here rather than duplicated.
const LOCALES = [
  { value: "fr", label: "FR" },
  { value: "en", label: "EN" },
  { value: "es", label: "ES" },
] as const;

export default function AdminEventDetailRoute() {
  const { slug = "" } = useParams();
  // Creator language preview (event.md / ADR-022): refetch the content in the chosen locale.
  const [locale, setLocale] = useState("fr");
  const event = useEventDetail(slug, locale);
  const revenue = useEventRevenue();

  if (event.isLoading)
    return <p className="text-sm text-muted-foreground">Chargement…</p>;
  if (event.error || !event.data)
    return (
      <div className="space-y-3">
        <p className="text-sm text-destructive">
          {event.error ? errorMessage(event.error) : "Événement introuvable."}
        </p>
        <Link to="/admin/events" className="text-sm text-brand-ink hover:underline">
          ← Événements
        </Link>
      </div>
    );

  const e = event.data;
  return (
    <AdminEventDetail
      event={e}
      revenue={revenue.data ?? []}
      locale={locale}
      onLocale={setLocale}
    />
  );
}

function LanguagePreview({
  value,
  source,
  onChange,
}: {
  value: string;
  source: string;
  onChange: (l: string) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="font-mono text-xs uppercase tracking-wide text-muted-foreground">
        Aperçu
      </span>
      <div className="inline-flex overflow-hidden rounded-md border">
        {LOCALES.map((l) => (
          <button
            key={l.value}
            type="button"
            onClick={() => onChange(l.value)}
            className={
              "px-2.5 py-1 text-xs font-medium " +
              (l.value === value
                ? "bg-primary text-primary-foreground"
                : "bg-background hover:bg-secondary")
            }
          >
            {l.label}
            {l.value === source ? " ·" : ""}
          </button>
        ))}
      </div>
    </div>
  );
}

function AdminEventDetail({
  event: e,
  revenue,
  locale,
  onLocale,
}: {
  event: NonNullable<ReturnType<typeof useEventDetail>["data"]>;
  revenue: EventRevenueRow[];
  locale: string;
  onLocale: (l: string) => void;
}) {
  const occs = e.occurrences as Occ[];
  const revByOcc = new Map(
    revenue.map((r) => [r.occurrence_id as string, r]),
  );
  const eventRevenue = occs
    .map((o) => revByOcc.get(o.id))
    .filter((r): r is EventRevenueRow => Boolean(r));
  const totalRegistered = occs.reduce((s, o) => s + (o.participant_count ?? 0), 0);
  const netCents = eventRevenue.reduce((s, r) => s + r.net_cents, 0);

  const [selected, setSelected] = useState("");
  const selectedOcc = selected || occs[0]?.id || "";
  // A scraped event is not run by NewHere (ADR-036): no admission, no attendees to manage.
  const isScraped = e.source_type === "scraper";

  const occColumns: Column<Occ>[] = [
    {
      key: "date",
      header: "Date",
      cell: (o) => new Date(o.start_at).toLocaleString(),
    },
    {
      key: "status",
      header: "Statut",
      cell: (o) =>
        o.status === "cancelled" ? (
          <Badge variant="destructive">Annulée</Badge>
        ) : (
          <Badge variant="secondary">Programmée</Badge>
        ),
    },
    {
      key: "registered",
      header: "Inscrits",
      cell: (o) =>
        o.capacity != null
          ? `${o.participant_count} / ${o.capacity}`
          : String(o.participant_count),
    },
    {
      key: "revenue",
      header: "Revenu net",
      cell: (o) => {
        const r = revByOcc.get(o.id);
        return r ? euros(r.net_cents) : "—";
      },
    },
    {
      key: "actions",
      header: "",
      // Scraped events aren't managed by NewHere → no inscrits/gérer actions.
      cell: (o) =>
        isScraped ? (
          <span className="text-xs text-muted-foreground">—</span>
        ) : (
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setSelected(o.id)}
            >
              Inscrits
            </Button>
            <Button asChild size="sm" variant="secondary">
              <Link to={`/occurrence/${o.id}/checkin`}>Gérer</Link>
            </Button>
          </div>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/admin/events"
          className="text-sm text-brand-ink hover:underline"
        >
          ← Événements
        </Link>
        <LanguagePreview
          value={locale}
          source={e.source_locale}
          onChange={onLocale}
        />
      </div>

      <Card className="space-y-3 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-serif text-3xl leading-none">{e.title}</h1>
          <Badge variant={e.status === "published" ? "secondary" : "outline"}>
            {e.status}
          </Badge>
          {e.is_featured && (
            <Badge className="border-transparent bg-brand/15 text-brand-ink">
              À la une
            </Badge>
          )}
        </div>
        <PublisherBadge
          publisher={e.publisher}
          curated={e.source_type === "scraper" && e.publisher.is_first_party}
        />
        {e.description && (
          <p className="whitespace-pre-line text-sm text-muted-foreground">
            {e.description}
          </p>
        )}
        <p className="font-mono text-sm uppercase tracking-wide text-muted-foreground">
          {e.is_free
            ? "Gratuit"
            : `${((e.price_cents ?? 0) / 100).toFixed(2)} ${e.currency ?? "EUR"}`}
          {e.member_discount_pct ? ` · −${e.member_discount_pct}% abonnés` : ""}
        </p>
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
      </Card>

      <section className="grid grid-cols-3 gap-3">
        <Stat label="Dates" value={String(occs.length)} />
        <Stat label="Inscrits (total)" value={String(totalRegistered)} />
        <Stat label="Revenu net" value={euros(netCents)} />
      </section>

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Occurrences</h2>
        <ResponsiveTable
          columns={occColumns}
          rows={occs}
          getRowKey={(o) => o.id}
          empty="Aucune date."
        />
      </section>

      <RefundList eventId={e.id} />

      <EventTranslationsEditor eventId={e.id} />

      {isScraped ? (
        <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
          Événement récupéré automatiquement : NewHere ne le gère pas. Aucune
          inscription ni gestion des présences — les visiteurs s'inscrivent sur
          le site de l'organisateur.
        </p>
      ) : (
        <>
          <EventCouponSection eventId={e.id} />
          <AttendeesSection occurrenceId={selectedOcc} />
        </>
      )}
    </div>
  );
}

// Create an event-scoped ticket coupon (% or fixed amount), backoffice.md / ADR-025.
function EventCouponSection({ eventId }: { eventId: string }) {
  const createPromo = useCreateAdminPromo();
  const [created, setCreated] = useState<string | null>(null);

  return (
    <section className="space-y-3">
      <h2 className="font-serif text-2xl">Coupon de réduction</h2>
      <Card className="space-y-3 p-4">
        <p className="text-sm text-muted-foreground">
          Un code promo applicable au paiement d'un billet de cet événement (%
          ou montant fixe).
        </p>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(ev) => {
            ev.preventDefault();
            const d = new FormData(ev.currentTarget);
            const code = String(d.get("code") || "")
              .trim()
              .toUpperCase();
            const discount_type = String(d.get("discount_type") || "percent");
            const value = Number(d.get("discount_value") || 0);
            if (!code || value <= 0) return;
            createPromo.mutate(
              {
                code,
                kind: "event_payment",
                event_id: eventId,
                discount_type,
                // percent: 0-100 ; amount: cents (input is in €)
                discount_value:
                  discount_type === "amount" ? Math.round(value * 100) : value,
                currency: discount_type === "amount" ? "eur" : null,
              },
              {
                onSuccess: () => {
                  setCreated(code);
                  toast.success(`Coupon ${code} créé.`);
                },
                onError: (e) => toast.error(errorMessage(e)),
              },
            );
            ev.currentTarget.reset();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="cp-code">Code</Label>
            <Input
              id="cp-code"
              name="code"
              placeholder="FETE10"
              className="w-40 uppercase"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Type</Label>
            <SelectField
              name="discount_type"
              ariaLabel="Type de réduction"
              defaultValue="percent"
              options={[
                { value: "percent", label: "Pourcentage (%)" },
                { value: "amount", label: "Montant (€)" },
              ]}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cp-value">Valeur</Label>
            <Input
              id="cp-value"
              name="discount_value"
              type="number"
              min="0"
              step="0.01"
              className="w-28"
            />
          </div>
          <Button type="submit" disabled={createPromo.isPending}>
            Créer le coupon
          </Button>
        </form>
        {created && (
          <p className="text-sm">
            Coupon actif :{" "}
            <span className="rounded bg-secondary px-2 py-0.5 font-mono font-semibold">
              {created}
            </span>
          </p>
        )}
      </Card>
    </section>
  );
}

function AttendeesSection({ occurrenceId }: { occurrenceId: string }) {
  const manage = useOccurrenceManage(occurrenceId);

  const columns: Column<Attendee>[] = [
    {
      key: "name",
      header: "Nom",
      cell: (a) => (
        <span className="flex items-center gap-2">
          <UserAvatar
            name={a.name ?? a.email ?? "?"}
            src={a.avatar_url}
            className="size-7"
          />
          <PersonLink userId={a.user_id} name={a.name ?? "—"} />
        </span>
      ),
    },
    { key: "email", header: "Email", cell: (a) => a.email ?? "—" },
    {
      key: "access",
      header: "Accès",
      cell: (a) => (a.access === "paid" ? "Payé" : "Gratuit"),
    },
    {
      key: "attendance",
      header: "Présence",
      cell: (a) =>
        a.attendance_status === "attended"
          ? `Présent${a.checkin_method ? ` (${a.checkin_method})` : ""}`
          : a.attendance_status === "no_show"
            ? "Absent"
            : "Inscrit",
    },
  ];

  return (
    <section className="space-y-3">
      <h2 className="font-serif text-2xl">Inscrits</h2>
      {manage.isLoading && (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      )}
      {manage.data && (
        <>
          <p className="text-sm text-muted-foreground">
            {new Date(manage.data.start_at).toLocaleString()} —{" "}
            {manage.data.registered_count} inscrits, {manage.data.attended_count}{" "}
            présents
          </p>
          <ResponsiveTable
            columns={columns}
            rows={manage.data.attendees}
            getRowKey={(a) => a.participant_id}
            empty="Aucun inscrit pour cette date."
          />
        </>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-3 text-center">
      <div className="font-serif text-2xl leading-none">{value}</div>
      <div className="mt-1 font-mono text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
    </Card>
  );
}

// Paid/refunded orders with Stripe references — who to refund on an archived paid event (ADR-073).
function RefundList({ eventId }: { eventId: string }) {
  const orders = useEventOrders(eventId);
  const rows = orders.data ?? [];
  if (rows.length === 0) return null;

  return (
    <section className="space-y-2">
      <h2 className="font-serif text-2xl">Billets payés / à rembourser</h2>
      <p className="text-sm text-muted-foreground">
        Références Stripe pour rembourser manuellement dans le tableau de bord Stripe.
      </p>
      <div className="space-y-2">
        {rows.map((o) => (
          <Card key={o.order_id} className="space-y-1 p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">
                {o.holder_name || o.email || "—"}
              </span>
              <span className="flex items-center gap-2">
                <span>
                  {(o.amount_cents / 100).toFixed(2)} {o.currency.toUpperCase()}
                </span>
                <Badge
                  variant={o.status === "refunded" ? "secondary" : "outline"}
                >
                  {o.status === "refunded" ? "Remboursé" : "Payé"}
                </Badge>
              </span>
            </div>
            <div className="break-all font-mono text-xs text-muted-foreground">
              {o.stripe_payment_intent_id
                ? `PaymentIntent : ${o.stripe_payment_intent_id}`
                : o.stripe_checkout_session_id
                  ? `Session : ${o.stripe_checkout_session_id}`
                  : "Référence Stripe indisponible (paiement hors Stripe / mode test)"}
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
