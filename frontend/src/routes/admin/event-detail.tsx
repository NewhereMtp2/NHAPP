import { useState } from "react";
import { Link, useParams } from "react-router";

import { PublisherBadge } from "@/components/publisher-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { type Column, ResponsiveTable } from "@/components/ui/responsive-table";
import { errorMessage } from "@/lib/errors";
import { googleMapsUrl } from "@/lib/maps";
import {
  type Attendee,
  type EventRevenueRow,
  useEventDetail,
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
export default function AdminEventDetailRoute() {
  const { slug = "" } = useParams();
  const event = useEventDetail(slug);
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
  return <AdminEventDetail event={e} revenue={revenue.data ?? []} />;
}

function AdminEventDetail({
  event: e,
  revenue,
}: {
  event: NonNullable<ReturnType<typeof useEventDetail>["data"]>;
  revenue: EventRevenueRow[];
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
      cell: (o) => (
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setSelected(o.id)}>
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
      <Link to="/admin/events" className="text-sm text-brand-ink hover:underline">
        ← Événements
      </Link>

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
        <PublisherBadge publisher={e.publisher} />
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

      <AttendeesSection occurrenceId={selectedOcc} />
    </div>
  );
}

function AttendeesSection({ occurrenceId }: { occurrenceId: string }) {
  const manage = useOccurrenceManage(occurrenceId);

  const columns: Column<Attendee>[] = [
    { key: "name", header: "Nom", cell: (a) => a.name ?? "—" },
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
