import { useState } from "react";
import { Link } from "react-router";

import { AdminAuditLog } from "@/components/admin/audit-log";
import { AdminDashboard } from "@/components/admin/dashboard";
import { AdminMatching } from "@/components/admin/matching";
import { AdminMembers } from "@/components/admin/members";
import { AdminPayments } from "@/components/admin/payments";
import { EventForm } from "@/components/events/event-form";
import { ImageUpload } from "@/components/images/image-upload";
import { OfferForm } from "@/components/offers/offer-form";
import { RoleGate } from "@/components/role-gate";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/errors";
import {
  type AdminCity,
  type Invite,
  useAdminCities,
  useAdminPartners,
  useAdminReports,
  useAdminScrapedEvents,
  useCategories,
  useCreateNewhereEvent,
  useCreateNewhereOffer,
  useCreatePartner,
  useInvitePartner,
  useNewhereEvents,
  useNewhereOffers,
  useReviewScrapedEvent,
} from "@/lib/queries";
import { useAuth } from "@/providers/auth";

export default function AdminSurface() {
  return (
    <RoleGate allow={["admin", "super_admin"]}>
      <AdminPanel />
    </RoleGate>
  );
}

function AdminPanel() {
  const { signOut } = useAuth();
  const queue = useAdminScrapedEvents();
  const cities = useAdminCities();
  const partners = useAdminPartners();
  const reports = useAdminReports();
  const review = useReviewScrapedEvent();
  const createPartner = useCreatePartner();
  const invite = useInvitePartner();
  const [invites, setInvites] = useState<Record<string, Invite>>({});
  const [tab, setTab] = useState<
    "dashboard" | "payments" | "matching" | "members" | "audit" | "gestion"
  >("dashboard");

  const busy = review.isPending || createPartner.isPending || invite.isPending;
  const error =
    (queue.error as unknown) ??
    (cities.error as unknown) ??
    (partners.error as unknown) ??
    review.error ??
    createPartner.error ??
    invite.error ??
    null;

  function submitPartner(form: HTMLFormElement) {
    const data = new FormData(form);
    createPartner.mutate(
      {
        name: data.get("name"),
        city_id: data.get("city_id"),
        organization_name: data.get("organization_name") || null,
      },
      { onSuccess: () => form.reset() },
    );
  }

  function submitInvite(partnerId: string, email: string) {
    invite.mutate(
      { partnerId, email: email || null },
      {
        onSuccess: (res) =>
          setInvites((prev) => ({ ...prev, [partnerId]: res })),
      },
    );
  }

  return (
    <main className="mx-auto max-w-2xl space-y-8 p-6">
      <header className="flex items-center justify-between border-b pb-3">
        <h1 className="text-xl font-bold">NewHere — Admin</h1>
        <div className="flex items-center gap-3 text-sm">
          <Link
            to="/app"
            className="text-primary underline-offset-4 hover:underline"
          >
            App
          </Link>
          <Button size="sm" variant="ghost" onClick={() => void signOut()}>
            Se déconnecter
          </Button>
        </div>
      </header>

      {error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(error)}
        </p>
      )}

      <nav className="flex flex-wrap gap-1 border-b text-sm">
        {(
          [
            ["dashboard", "Tableau de bord"],
            ["payments", "Paiements"],
            ["matching", "Rencontres"],
            ["members", "Membres"],
            ["audit", "Audit"],
            ["gestion", "Gestion"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`-mb-px border-b-2 px-3 py-2 ${
              tab === key
                ? "border-primary font-semibold"
                : "border-transparent text-muted-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === "dashboard" && <AdminDashboard />}
      {tab === "payments" && <AdminPayments />}
      {tab === "matching" && <AdminMatching />}
      {tab === "members" && <AdminMembers />}
      {tab === "audit" && <AdminAuditLog />}

      {tab === "gestion" && (
        <div className="space-y-8">
          <NewhereContent cities={cities.data ?? []} />

      {/* Partners */}
      <section className="space-y-3">
        <h2 className="font-semibold">Partenaires</h2>
        <form
          className="flex flex-wrap items-end gap-2 rounded-md border p-3"
          onSubmit={(e) => {
            e.preventDefault();
            submitPartner(e.currentTarget);
          }}
        >
          <input
            name="name"
            placeholder="Nom du partenaire"
            required
            className="rounded-md border p-2 text-sm"
          />
          <input
            name="organization_name"
            placeholder="Organisation (option.)"
            className="rounded-md border p-2 text-sm"
          />
          <select
            name="city_id"
            required
            className="rounded-md border p-2 text-sm"
          >
            <option value="">Ville…</option>
            {(cities.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <Button type="submit" size="sm" disabled={busy}>
            Créer
          </Button>
        </form>

        {(partners.data ?? []).map((p) => (
          <div key={p.id} className="space-y-2 rounded-md border p-2">
            <div className="text-sm font-medium">{p.name}</div>

            <div className="text-xs">
              <span className="text-muted-foreground">Membres : </span>
              {p.members.length === 0 ? (
                <span className="text-muted-foreground">aucun</span>
              ) : (
                p.members.map((m) => (
                  <span
                    key={m.email}
                    className="mr-1 inline-block rounded bg-secondary px-1.5 py-0.5"
                  >
                    {m.email} ({m.role})
                  </span>
                ))
              )}
              {p.pending_invites > 0 && (
                <span className="ml-1 text-muted-foreground">
                  · {p.pending_invites} invitation(s) en attente
                </span>
              )}
            </div>

            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                submitInvite(p.id, String(fd.get("email") || ""));
              }}
            >
              <input
                name="email"
                type="email"
                placeholder="Email (option. → envoie un mail)"
                className="rounded-md border p-1.5 text-sm"
              />
              <Button type="submit" size="sm" variant="outline" disabled={busy}>
                Générer une invitation
              </Button>
            </form>
            {invites[p.id] && (
              <div className="break-all rounded-md bg-secondary p-2 text-xs">
                Lien d'invitation
                {invites[p.id].emailed ? " (email envoyé) " : " "}:{" "}
                <a className="text-primary underline" href={invites[p.id].url}>
                  {invites[p.id].url}
                </a>
              </div>
            )}
          </div>
        ))}
        {(partners.data ?? []).length === 0 && (
          <p className="text-sm text-muted-foreground">
            Aucun partenaire. Crées-en un ci-dessus.
          </p>
        )}
      </section>

      {/* Scraped events review */}
      <section className="space-y-2">
        <h2 className="font-semibold">
          File de modération — événements scrappés
        </h2>
        {(queue.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">File vide.</p>
        ) : (
          (queue.data ?? []).map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between gap-2 rounded-md border p-2"
            >
              <div className="text-sm">
                <div className="font-medium">{s.raw_title}</div>
                <div className="text-muted-foreground">
                  {s.review_status}
                  {s.duplicate_status !== "unique"
                    ? ` · ${s.duplicate_status}`
                    : ""}
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => review.mutate({ id: s.id, action: "approve" })}
                >
                  Approuver
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => review.mutate({ id: s.id, action: "reject" })}
                >
                  Rejeter
                </Button>
              </div>
            </div>
          ))
        )}
        <Button size="sm" variant="ghost" onClick={() => void queue.refetch()}>
          Recharger
        </Button>
      </section>

      {/* Moderation queue */}
      <section className="space-y-2">
        <h2 className="font-semibold">Modération — signalements</h2>
        {(reports.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun signalement.</p>
        ) : (
          (reports.data ?? []).map((r) => (
            <div key={r.id} className="rounded-md border p-2 text-sm">
              <div className="font-medium">
                {r.reported_email}{" "}
                <span className="rounded bg-secondary px-1.5 py-0.5 text-xs">
                  {r.reason}
                </span>
              </div>
              <div className="text-muted-foreground">
                signalé par {r.reporter_email}
                {r.details ? ` · ${r.details}` : ""}
              </div>
            </div>
          ))
        )}
      </section>
        </div>
      )}
    </main>
  );
}

function NewhereContent({ cities }: { cities: AdminCity[] }) {
  const categories = useCategories();
  const newhereEvents = useNewhereEvents();
  const newhereOffers = useNewhereOffers();
  const createEvent = useCreateNewhereEvent();
  const createOffer = useCreateNewhereOffer();
  const busy = createEvent.isPending || createOffer.isPending;
  const error = createEvent.error ?? createOffer.error ?? null;
  const msg = createEvent.isSuccess
    ? "Événement NewHere créé."
    : createOffer.isSuccess
      ? "Offre NewHere créée."
      : null;

  return (
    <section className="space-y-3">
      <h2 className="font-semibold">Contenu NewHere</h2>
      <p className="text-sm text-muted-foreground">
        Events et offres publiés directement par NewHere (sans partenaire).
      </p>
      {msg && <p className="rounded-md bg-secondary p-2 text-sm">{msg}</p>}
      {error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(error)}
        </p>
      )}

      <div className="space-y-3 rounded-md border p-3">
        <h3 className="text-sm font-medium">Créer un événement NewHere</h3>
        <EventForm
          categories={categories.data ?? []}
          cities={cities}
          withFeatured
          submitting={busy}
          submitLabel="Créer l'événement"
          onSubmit={(values, reset) =>
            createEvent.mutate(values, { onSuccess: reset })
          }
        />
      </div>

      <div className="space-y-3 rounded-md border p-3">
        <h3 className="text-sm font-medium">Créer une offre NewHere</h3>
        <OfferForm
          cities={cities}
          withFeatured
          submitting={busy}
          onSubmit={(values, reset) =>
            createOffer.mutate(values, { onSuccess: reset })
          }
        />
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-medium">Events NewHere (image)</h3>
        {(newhereEvents.data ?? []).length === 0 && (
          <p className="text-sm text-muted-foreground">Aucun event NewHere.</p>
        )}
        {(newhereEvents.data ?? []).map((e) => (
          <div
            key={e.id}
            className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm"
          >
            <div className="flex items-center gap-2">
              {e.cover_url && (
                <img
                  src={e.cover_url}
                  alt=""
                  className="h-10 w-10 rounded object-cover"
                  loading="lazy"
                />
              )}
              <span className="font-medium">{e.title}</span>
              <span className="rounded bg-secondary px-1.5 py-0.5 text-xs">
                {e.status}
              </span>
            </div>
            <ImageUpload entityType="event" entityId={e.id} />
          </div>
        ))}
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-medium">Offres NewHere (image)</h3>
        {(newhereOffers.data ?? []).length === 0 && (
          <p className="text-sm text-muted-foreground">Aucune offre NewHere.</p>
        )}
        {(newhereOffers.data ?? []).map((o) => (
          <div
            key={o.id}
            className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm"
          >
            <div className="flex items-center gap-2">
              {o.cover_url && (
                <img
                  src={o.cover_url}
                  alt=""
                  className="h-10 w-10 rounded object-cover"
                  loading="lazy"
                />
              )}
              <span className="font-medium">{o.title}</span>
              <span className="rounded bg-secondary px-1.5 py-0.5 text-xs">
                {o.status}
              </span>
            </div>
            <ImageUpload entityType="offer" entityId={o.id} />
          </div>
        ))}
      </div>
    </section>
  );
}
