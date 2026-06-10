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
  candidate_event_id: string | null;
}

// Admin back-office (ADR-014). Lazy-loaded; access is enforced server-side too.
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setQueue(await apiFetch<ScrapedEvent[]>("/admin/scraped-events"));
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

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-6">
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

      <section className="space-y-2">
        <h2 className="font-semibold">File de modération — événements scrappés</h2>
        {queue.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            File vide. Ingère un fixture via <code>POST /internal/scraped-events</code> (clé interne,
            cf EXPLORATION.md), puis recharge.
          </p>
        ) : (
          queue.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between gap-2 rounded-md border p-2"
            >
              <div className="text-sm">
                <div className="font-medium">{s.raw_title}</div>
                <div className="text-muted-foreground">
                  {s.review_status}
                  {s.duplicate_status !== "unique" ? ` · ${s.duplicate_status}` : ""}
                  {s.similarity_score != null ? ` (${s.similarity_score})` : ""}
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" disabled={busy} onClick={() => void review(s.id, "approve")}>
                  Approuver
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void review(s.id, "reject")}
                >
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
