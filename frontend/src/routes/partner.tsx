import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";

import { RoleGate } from "@/components/role-gate";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { useCreateOffer, usePartnerOffers, useSetOfferStatus } from "@/lib/queries";
import { useAuth } from "@/providers/auth";

const OFFER_TYPES: { value: string; label: string }[] = [
  { value: "local_promotion", label: "Promo locale" },
  { value: "partner_service", label: "Service partenaire" },
  { value: "affiliate_link", label: "Lien affilié" },
];

interface PartnerCtx {
  id: string;
  name: string;
  city_id: string;
  organization_id: string;
  role: string;
}
interface Category {
  slug: string;
  label: string;
}
interface EventSummary {
  id: string;
  slug: string;
  title: string;
  status: string;
  is_free: boolean;
  price_cents: number | null;
  next_occurrence_start: string | null;
}

export default function PartnerSurface() {
  return (
    <RoleGate allow={["partner_admin", "partner_member", "admin", "super_admin"]}>
      <PartnerDashboard />
    </RoleGate>
  );
}

function PartnerDashboard() {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const [partner, setPartner] = useState<PartnerCtx | null>(null);
  const [noPartner, setNoPartner] = useState(false);
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const ctx = await apiFetch<PartnerCtx[]>("/partner/context");
      if (ctx.length === 0) {
        setNoPartner(true);
        return;
      }
      setPartner(ctx[0]);
      setEvents(await apiFetch<EventSummary[]>("/partner/events"));
      try {
        setCategories(await apiFetch<Category[]>("/categories"));
      } catch {
        setCategories([]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function createEvent(form: HTMLFormElement) {
    if (!partner) return;
    const data = new FormData(form);
    const slugs = data.getAll("cat").map(String);
    if (slugs.length === 0) {
      setError("Choisis au moins une catégorie.");
      return;
    }
    const isFree = data.get("is_free") === "on";
    const startLocal = String(data.get("start_at"));
    setBusy(true);
    setError(null);
    try {
      await apiFetch("/events", {
        method: "POST",
        body: JSON.stringify({
          title: data.get("title"),
          description: data.get("description") || null,
          city_id: partner.city_id,
          partner_id: partner.id,
          category_slugs: slugs,
          primary_category_slug: slugs[0],
          recurrence_type: data.get("recurrence_type"),
          start_at: new Date(startLocal).toISOString(),
          is_free: isFree,
          price_cents: isFree ? null : Math.round(Number(data.get("price") || 0) * 100),
          currency: isFree ? null : "eur",
          capacity: data.get("capacity") ? Number(data.get("capacity")) : null,
          status: data.get("status"),
        }),
      });
      setMsg("Événement créé.");
      form.reset();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  async function openCheckin(slug: string) {
    setBusy(true);
    setError(null);
    try {
      const detail = await apiFetch<{ occurrences: { id: string }[] }>(`/events/${slug}`);
      const occ = detail.occurrences[0];
      if (!occ) throw new Error("Aucune date disponible");
      navigate(`/occurrence/${occ.id}/checkin`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
      setBusy(false);
    }
  }

  async function toggleStatus(ev: EventSummary) {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/events/${ev.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: ev.status === "published" ? "draft" : "published" }),
      });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-6">
      <header className="flex items-center justify-between border-b pb-3">
        <h1 className="text-xl font-bold">NewHere — Partenaire</h1>
        <div className="flex items-center gap-3 text-sm">
          <Link to="/app" className="text-primary underline-offset-4 hover:underline">
            App
          </Link>
          <Button size="sm" variant="ghost" onClick={() => void signOut()}>
            Se déconnecter
          </Button>
        </div>
      </header>

      {msg && <p className="rounded-md bg-secondary p-2 text-sm">{msg}</p>}
      {error && <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">{error}</p>}

      {noPartner ? (
        <p className="text-sm text-muted-foreground">
          Aucun partenaire associé à ce compte. Demande à un admin (ou
          <code> make dev-partner EMAIL=&lt;ton-email&gt; </code>).
        </p>
      ) : (
        partner && (
          <>
            <p className="text-sm text-muted-foreground">
              Partenaire : <span className="font-medium text-foreground">{partner.name}</span> ({partner.role})
            </p>

            <section className="space-y-3 rounded-md border p-4">
              <h2 className="font-semibold">Créer un événement</h2>
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void createEvent(e.currentTarget);
                }}
              >
                <input name="title" placeholder="Titre" required className="w-full rounded-md border p-2" />
                <textarea name="description" placeholder="Description" className="w-full rounded-md border p-2" />
                <div className="flex flex-wrap gap-2 text-sm">
                  {categories.map((c) => (
                    <label key={c.slug} className="flex items-center gap-1 rounded-md border px-2 py-1">
                      <input type="checkbox" name="cat" value={c.slug} /> {c.label}
                    </label>
                  ))}
                </div>
                <div className="flex flex-wrap gap-3 text-sm">
                  <label className="flex items-center gap-1">
                    Date
                    <input type="datetime-local" name="start_at" required className="rounded-md border p-1" />
                  </label>
                  <label className="flex items-center gap-1">
                    Récurrence
                    <select name="recurrence_type" className="rounded-md border p-1">
                      <option value="none">Aucune</option>
                      <option value="weekly">Hebdo</option>
                      <option value="monthly">Mensuel</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-1">
                    Capacité
                    <input type="number" name="capacity" min="1" placeholder="∞" className="w-20 rounded-md border p-1" />
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <label className="flex items-center gap-1">
                    <input type="checkbox" name="is_free" defaultChecked /> Gratuit
                  </label>
                  <label className="flex items-center gap-1">
                    Prix (€)
                    <input type="number" name="price" min="0" step="0.01" className="w-24 rounded-md border p-1" />
                  </label>
                  <label className="flex items-center gap-1">
                    Statut
                    <select name="status" className="rounded-md border p-1">
                      <option value="draft">Brouillon</option>
                      <option value="published">Publié</option>
                    </select>
                  </label>
                </div>
                <Button type="submit" disabled={busy}>
                  Créer
                </Button>
              </form>
            </section>

            <section className="space-y-2">
              <h2 className="font-semibold">Mes événements</h2>
              {events.length === 0 && <p className="text-sm text-muted-foreground">Aucun événement.</p>}
              {events.map((e) => (
                <div key={e.id} className="flex items-center justify-between gap-2 rounded-md border p-2">
                  <div className="text-sm">
                    <div className="font-medium">
                      {e.title}{" "}
                      <span className="rounded bg-secondary px-1.5 py-0.5 text-xs">{e.status}</span>
                    </div>
                    <div className="text-muted-foreground">
                      {e.is_free ? "Gratuit" : `${((e.price_cents ?? 0) / 100).toFixed(2)} €`}
                      {e.next_occurrence_start
                        ? ` · ${new Date(e.next_occurrence_start).toLocaleString()}`
                        : ""}
                      {e.status === "published" && (
                        <>
                          {" · "}
                          <a
                            className="text-primary underline-offset-4 hover:underline"
                            href={`/public/events/${e.slug}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            page publique
                          </a>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void openCheckin(e.slug)}
                    >
                      Check-in
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void toggleStatus(e)}
                    >
                      {e.status === "published" ? "Dépublier" : "Publier"}
                    </Button>
                  </div>
                </div>
              ))}
            </section>

            <PartnerOffers partnerId={partner.id} />
          </>
        )
      )}
    </main>
  );
}

function PartnerOffers({ partnerId }: { partnerId: string }) {
  const offers = usePartnerOffers(Boolean(partnerId));
  const createOffer = useCreateOffer();
  const setStatus = useSetOfferStatus();
  const busy = createOffer.isPending || setStatus.isPending;
  const error =
    createOffer.error ?? setStatus.error ?? (offers.error as unknown) ?? null;

  function submit(form: HTMLFormElement) {
    const data = new FormData(form);
    const endsLocal = String(data.get("ends_at") || "");
    createOffer.mutate(
      {
        partner_id: partnerId,
        title: String(data.get("title")),
        description: String(data.get("description") || "") || null,
        offer_type: String(data.get("offer_type")),
        ends_at: endsLocal ? new Date(endsLocal).toISOString() : null,
        status: data.get("status") === "published" ? "published" : "draft",
      },
      { onSuccess: () => form.reset() },
    );
  }

  return (
    <section className="space-y-3">
      {error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(error)}
        </p>
      )}

      <div className="space-y-3 rounded-md border p-4">
        <h2 className="font-semibold">Créer une offre</h2>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit(e.currentTarget);
          }}
        >
          <input
            name="title"
            placeholder="Titre"
            required
            className="w-full rounded-md border p-2"
          />
          <textarea
            name="description"
            placeholder="Description"
            className="w-full rounded-md border p-2"
          />
          <div className="flex flex-wrap items-center gap-3 text-sm">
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
              <input type="datetime-local" name="ends_at" className="rounded-md border p-1" />
            </label>
            <label className="flex items-center gap-1">
              Statut
              <select name="status" className="rounded-md border p-1">
                <option value="draft">Brouillon</option>
                <option value="published">Publié</option>
              </select>
            </label>
          </div>
          <Button type="submit" disabled={busy}>
            Créer l'offre
          </Button>
        </form>
      </div>

      <section className="space-y-2">
        <h2 className="font-semibold">Mes offres</h2>
        {(offers.data ?? []).length === 0 && (
          <p className="text-sm text-muted-foreground">Aucune offre.</p>
        )}
        {(offers.data ?? []).map((o) => (
          <div key={o.id} className="flex items-center justify-between gap-2 rounded-md border p-2">
            <div className="text-sm">
              <div className="font-medium">
                {o.title}{" "}
                <span className="rounded bg-secondary px-1.5 py-0.5 text-xs">{o.status}</span>
              </div>
              <div className="text-muted-foreground">
                {OFFER_TYPES.find((t) => t.value === o.offer_type)?.label ?? o.offer_type}
                {` · ${o.redemption_count ?? 0} utilisation(s)`}
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              {o.status === "published" ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setStatus.mutate({ id: o.id, status: "archived" })}
                >
                  Archiver
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setStatus.mutate({ id: o.id, status: "published" })}
                >
                  Publier
                </Button>
              )}
            </div>
          </div>
        ))}
      </section>
    </section>
  );
}
