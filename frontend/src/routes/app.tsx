import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";

import { RoleGate } from "@/components/role-gate";
import { Button } from "@/components/ui/button";
import { ApiError, apiFetch } from "@/lib/api";
import { useAuth } from "@/providers/auth";

interface Me {
  id: string;
  email: string;
  display_name: string;
  city_id: string | null;
  roles: string[];
}
interface EventSummary {
  id: string;
  slug: string;
  title: string;
  is_free: boolean;
  price_cents: number | null;
  next_occurrence_start: string | null;
}
interface OccurrenceLite {
  id: string;
  start_at: string;
}
interface Reco {
  event_id: string;
  score: number;
  reason: string;
}

export default function AppSurface() {
  return (
    <RoleGate allow={["user", "admin", "super_admin"]}>
      <Dashboard />
    </RoleGate>
  );
}

function Dashboard() {
  const { hasRole, signOut } = useAuth();
  const [me, setMe] = useState<Me | null>(null);
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [recos, setRecos] = useState<Reco[]>([]);
  const [registeredEventIds, setRegisteredEventIds] = useState<Set<string>>(new Set());
  const [gated, setGated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setMe(await apiFetch<Me>("/me"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
      return;
    }
    try {
      setEvents(await apiFetch<EventSummary[]>("/events"));
      setGated(false);
      try {
        const regs = await apiFetch<{ event_id: string }[]>("/me/registrations");
        setRegisteredEventIds(new Set(regs.map((r) => r.event_id)));
      } catch {
        setRegisteredEventIds(new Set());
      }
      try {
        setRecos((await apiFetch<{ items: Reco[] }>("/recommendations/events")).items);
      } catch {
        setRecos([]);
      }
    } catch (e) {
      if (e instanceof ApiError && e.problem.status === 402) setGated(true);
      else setError(e instanceof Error ? e.message : "Erreur");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function subscribe() {
    setBusy(true);
    setError(null);
    try {
      const checkout = await apiFetch<{ subscription_id: string }>(
        "/billing/create-subscription-checkout",
        { method: "POST", body: JSON.stringify({ plan: "monthly" }) },
      );
      await apiFetch("/dev/stripe/complete", {
        method: "POST",
        body: JSON.stringify({ kind: "subscription", id: checkout.subscription_id }),
      });
      setMsg("Abonnement activé (test).");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  async function setCity() {
    setBusy(true);
    try {
      await apiFetch("/profile", {
        method: "PATCH",
        body: JSON.stringify({
          city_slug: "montpellier",
          preferred_category_slugs: ["concert", "outdoor", "sport"],
        }),
      });
      setMsg("Ville et centres d'intérêt définis (Montpellier).");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  async function register(ev: EventSummary) {
    setBusy(true);
    setError(null);
    try {
      const detail = await apiFetch<{ occurrences: OccurrenceLite[] }>(`/events/${ev.slug}`);
      const occ = detail.occurrences[0];
      if (!occ) throw new Error("Aucune date disponible");
      await apiFetch(`/occurrences/${occ.id}/register`, { method: "POST" });
      setRegisteredEventIds((prev) => new Set(prev).add(ev.id));
      setMsg(`Inscription confirmée : ${ev.title}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  const titleById = Object.fromEntries(events.map((e) => [e.id, e.title]));

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-6">
      <header className="flex items-center justify-between border-b pb-3">
        <h1 className="text-xl font-bold">NewHere</h1>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-muted-foreground">{me?.email}</span>
          {hasRole("partner_admin") || hasRole("partner_member") ? (
            <Link to="/partner" className="text-primary underline-offset-4 hover:underline">
              Partenaire
            </Link>
          ) : null}
          {hasRole("admin") || hasRole("super_admin") ? (
            <Link to="/admin" className="text-primary underline-offset-4 hover:underline">
              Admin
            </Link>
          ) : null}
          <Button size="sm" variant="ghost" onClick={() => void signOut()}>
            Se déconnecter
          </Button>
        </div>
      </header>

      {msg && <p className="rounded-md bg-secondary p-2 text-sm">{msg}</p>}
      {error && <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">{error}</p>}

      {gated ? (
        <section className="space-y-3 rounded-md border p-4 text-center">
          <h2 className="font-semibold">Abonnement requis</h2>
          <p className="text-sm text-muted-foreground">
            L'app est réservée aux abonnés. Active un abonnement de test pour débloquer.
          </p>
          <Button onClick={() => void subscribe()} disabled={busy}>
            S'abonner (test)
          </Button>
        </section>
      ) : (
        <>
          {me && !me.city_id && (
            <Button variant="outline" onClick={() => void setCity()} disabled={busy}>
              Définir ma ville (Montpellier)
            </Button>
          )}

          <section className="space-y-2">
            <h2 className="font-semibold">Recommandés pour vous</h2>
            {recos.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Aucune reco (définis ta ville/intérêts).
              </p>
            )}
            {recos.map((r) => (
              <div key={r.event_id} className="rounded-md border p-2 text-sm">
                <div className="font-medium">{titleById[r.event_id] ?? r.event_id}</div>
                <div className="text-muted-foreground">{r.reason}</div>
              </div>
            ))}
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold">Événements</h2>
            {events.map((e) => (
              <div
                key={e.id}
                className="flex items-center justify-between gap-2 rounded-md border p-2"
              >
                <div className="text-sm">
                  <div className="font-medium">{e.title}</div>
                  <div className="text-muted-foreground">
                    {e.is_free ? "Gratuit" : `${((e.price_cents ?? 0) / 100).toFixed(2)} €`}
                    {e.next_occurrence_start
                      ? ` · ${new Date(e.next_occurrence_start).toLocaleString()}`
                      : ""}
                  </div>
                </div>
                {registeredEventIds.has(e.id) ? (
                  <Button size="sm" variant="secondary" disabled>
                    Inscrit ✓
                  </Button>
                ) : (
                  <Button size="sm" disabled={busy} onClick={() => void register(e)}>
                    S'inscrire
                  </Button>
                )}
              </div>
            ))}
          </section>
        </>
      )}
    </main>
  );
}
