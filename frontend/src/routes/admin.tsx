import { useState } from "react";
import { Link } from "react-router";

import { RoleGate } from "@/components/role-gate";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/errors";
import {
  type AdminCity,
  type Invite,
  useAdminCities,
  useAdminPartners,
  useAdminScrapedEvents,
  useCategories,
  useCreateNewhereEvent,
  useCreateNewhereOffer,
  useCreatePartner,
  useInvitePartner,
  useReviewScrapedEvent,
} from "@/lib/queries";
import { useAuth } from "@/providers/auth";

const OFFER_TYPES: { value: string; label: string }[] = [
  { value: "local_promotion", label: "Promo locale" },
  { value: "partner_service", label: "Service partenaire" },
  { value: "affiliate_link", label: "Lien affilié" },
];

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
  const review = useReviewScrapedEvent();
  const createPartner = useCreatePartner();
  const invite = useInvitePartner();
  const [invites, setInvites] = useState<Record<string, Invite>>({});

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
    </main>
  );
}

function NewhereContent({ cities }: { cities: AdminCity[] }) {
  const categories = useCategories();
  const createEvent = useCreateNewhereEvent();
  const createOffer = useCreateNewhereOffer();
  const busy = createEvent.isPending || createOffer.isPending;
  const error = createEvent.error ?? createOffer.error ?? null;
  const msg = createEvent.isSuccess
    ? "Événement NewHere créé."
    : createOffer.isSuccess
      ? "Offre NewHere créée."
      : null;

  function submitEvent(form: HTMLFormElement) {
    const data = new FormData(form);
    const slugs = data.getAll("cat").map(String);
    if (slugs.length === 0) return;
    const isFree = data.get("is_free") === "on";
    // partner_id omitted → NewHere first-party event (ADR-048).
    createEvent.mutate(
      {
        title: data.get("title"),
        description: data.get("description") || null,
        city_id: data.get("city_id"),
        category_slugs: slugs,
        primary_category_slug: slugs[0],
        recurrence_type: "none",
        start_at: new Date(String(data.get("start_at"))).toISOString(),
        is_free: isFree,
        price_cents: isFree
          ? null
          : Math.round(Number(data.get("price") || 0) * 100),
        currency: isFree ? null : "eur",
        capacity: data.get("capacity") ? Number(data.get("capacity")) : null,
        status: data.get("status"),
      },
      { onSuccess: () => form.reset() },
    );
  }

  function submitOffer(form: HTMLFormElement) {
    const data = new FormData(form);
    const endsLocal = String(data.get("ends_at") || "");
    // partner_id omitted + city_id → NewHere first-party offer (ADR-048).
    createOffer.mutate(
      {
        city_id: data.get("city_id"),
        title: data.get("title"),
        description: String(data.get("description") || "") || null,
        offer_type: data.get("offer_type"),
        ends_at: endsLocal ? new Date(endsLocal).toISOString() : null,
        status: data.get("status"),
      },
      { onSuccess: () => form.reset() },
    );
  }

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
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            submitEvent(e.currentTarget);
          }}
        >
          <input
            name="title"
            placeholder="Titre"
            required
            className="w-full rounded-md border p-2 text-sm"
          />
          <textarea
            name="description"
            placeholder="Description"
            className="w-full rounded-md border p-2 text-sm"
          />
          <div className="flex flex-wrap gap-2 text-sm">
            {(categories.data ?? []).map((c) => (
              <label
                key={c.slug}
                className="flex items-center gap-1 rounded-md border px-2 py-1"
              >
                <input type="checkbox" name="cat" value={c.slug} /> {c.label}
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <select name="city_id" required className="rounded-md border p-1">
              <option value="">Ville…</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1">
              Date
              <input
                type="datetime-local"
                name="start_at"
                required
                className="rounded-md border p-1"
              />
            </label>
            <label className="flex items-center gap-1">
              Capacité
              <input
                type="number"
                name="capacity"
                min="1"
                placeholder="∞"
                className="w-20 rounded-md border p-1"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-1">
              <input type="checkbox" name="is_free" defaultChecked /> Gratuit
            </label>
            <label className="flex items-center gap-1">
              Prix (€)
              <input
                type="number"
                name="price"
                min="0"
                step="0.01"
                className="w-24 rounded-md border p-1"
              />
            </label>
            <label className="flex items-center gap-1">
              Statut
              <select name="status" className="rounded-md border p-1">
                <option value="draft">Brouillon</option>
                <option value="published">Publié</option>
              </select>
            </label>
          </div>
          <Button type="submit" size="sm" disabled={busy}>
            Créer l'événement
          </Button>
        </form>
      </div>

      <div className="space-y-3 rounded-md border p-3">
        <h3 className="text-sm font-medium">Créer une offre NewHere</h3>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            submitOffer(e.currentTarget);
          }}
        >
          <input
            name="title"
            placeholder="Titre"
            required
            className="w-full rounded-md border p-2 text-sm"
          />
          <textarea
            name="description"
            placeholder="Description"
            className="w-full rounded-md border p-2 text-sm"
          />
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <select name="city_id" required className="rounded-md border p-1">
              <option value="">Ville…</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1">
              Type
              <select name="offer_type" className="rounded-md border p-1">
                {OFFER_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1">
              Fin
              <input
                type="datetime-local"
                name="ends_at"
                className="rounded-md border p-1"
              />
            </label>
            <label className="flex items-center gap-1">
              Statut
              <select name="status" className="rounded-md border p-1">
                <option value="draft">Brouillon</option>
                <option value="published">Publié</option>
              </select>
            </label>
          </div>
          <Button type="submit" size="sm" disabled={busy}>
            Créer l'offre
          </Button>
        </form>
      </div>
    </section>
  );
}
