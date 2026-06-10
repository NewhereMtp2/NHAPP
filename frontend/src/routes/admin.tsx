import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";

import { RoleGate } from "@/components/role-gate";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/providers/auth";

interface ScrapedEvent {
  id: string;
  raw_title: string;
  review_status: string;
  duplicate_status: string;
  similarity_score: number | null;
}
interface City {
  id: string;
  slug: string;
  name: string;
}
interface PartnerMember {
  email: string;
  display_name: string;
  role: string;
  joined_at: string;
}
interface Partner {
  id: string;
  name: string;
  city_id: string;
  status: string;
  members: PartnerMember[];
  pending_invites: number;
}
interface Invite {
  url: string;
  email: string | null;
  emailed: boolean;
}

export default function AdminSurface() {
  return (
    <RoleGate allow={["admin", "super_admin"]}>
      <AdminPanel />
    </RoleGate>
  );
}

function AdminPanel() {
  const { signOut } = useAuth();
  const [queue, setQueue] = useState<ScrapedEvent[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [invites, setInvites] = useState<Record<string, Invite>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [q, c, p] = await Promise.all([
        apiFetch<ScrapedEvent[]>("/admin/scraped-events"),
        apiFetch<City[]>("/admin/cities"),
        apiFetch<Partner[]>("/admin/partners"),
      ]);
      setQueue(q);
      setCities(c);
      setPartners(p);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function review(id: string, action: "approve" | "reject") {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/admin/scraped-events/${id}/${action}`, { method: "POST" });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  async function createPartner(form: HTMLFormElement) {
    const data = new FormData(form);
    setBusy(true);
    setError(null);
    try {
      await apiFetch("/admin/partners", {
        method: "POST",
        body: JSON.stringify({
          name: data.get("name"),
          city_id: data.get("city_id"),
          organization_name: data.get("organization_name") || null,
        }),
      });
      form.reset();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  async function invite(partnerId: string, email: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<Invite>(`/admin/partners/${partnerId}/invite`, {
        method: "POST",
        body: JSON.stringify({ email: email || null }),
      });
      setInvites((prev) => ({ ...prev, [partnerId]: res }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl space-y-8 p-6">
      <header className="flex items-center justify-between border-b pb-3">
        <h1 className="text-xl font-bold">NewHere — Admin</h1>
        <div className="flex items-center gap-3 text-sm">
          <Link to="/app" className="text-primary underline-offset-4 hover:underline">
            App
          </Link>
          <Button size="sm" variant="ghost" onClick={() => void signOut()}>
            Se déconnecter
          </Button>
        </div>
      </header>

      {error && <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">{error}</p>}

      {/* Partners */}
      <section className="space-y-3">
        <h2 className="font-semibold">Partenaires</h2>
        <form
          className="flex flex-wrap items-end gap-2 rounded-md border p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void createPartner(e.currentTarget);
          }}
        >
          <input name="name" placeholder="Nom du partenaire" required className="rounded-md border p-2 text-sm" />
          <input
            name="organization_name"
            placeholder="Organisation (option.)"
            className="rounded-md border p-2 text-sm"
          />
          <select name="city_id" required className="rounded-md border p-2 text-sm">
            <option value="">Ville…</option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <Button type="submit" size="sm" disabled={busy}>
            Créer
          </Button>
        </form>

        {partners.map((p) => (
          <div key={p.id} className="space-y-2 rounded-md border p-2">
            <div className="text-sm font-medium">{p.name}</div>

            <div className="text-xs">
              <span className="text-muted-foreground">Membres : </span>
              {p.members.length === 0 ? (
                <span className="text-muted-foreground">aucun</span>
              ) : (
                p.members.map((m) => (
                  <span key={m.email} className="mr-1 inline-block rounded bg-secondary px-1.5 py-0.5">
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
                void invite(p.id, String(fd.get("email") || ""));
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
                Lien d'invitation{invites[p.id].emailed ? " (email envoyé) " : " "}:{" "}
                <a className="text-primary underline" href={invites[p.id].url}>
                  {invites[p.id].url}
                </a>
              </div>
            )}
          </div>
        ))}
        {partners.length === 0 && (
          <p className="text-sm text-muted-foreground">Aucun partenaire. Crées-en un ci-dessus.</p>
        )}
      </section>

      {/* Scraped events review */}
      <section className="space-y-2">
        <h2 className="font-semibold">File de modération — événements scrappés</h2>
        {queue.length === 0 ? (
          <p className="text-sm text-muted-foreground">File vide.</p>
        ) : (
          queue.map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-2 rounded-md border p-2">
              <div className="text-sm">
                <div className="font-medium">{s.raw_title}</div>
                <div className="text-muted-foreground">
                  {s.review_status}
                  {s.duplicate_status !== "unique" ? ` · ${s.duplicate_status}` : ""}
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" disabled={busy} onClick={() => void review(s.id, "approve")}>
                  Approuver
                </Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void review(s.id, "reject")}>
                  Rejeter
                </Button>
              </div>
            </div>
          ))
        )}
        <Button size="sm" variant="ghost" onClick={() => void load()}>
          Recharger
        </Button>
      </section>
    </main>
  );
}
