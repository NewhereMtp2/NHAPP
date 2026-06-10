import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";

import { RoleGate } from "@/components/role-gate";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";

interface Attendee {
  registration_id: string;
  name: string | null;
  email: string | null;
  attendance_status: string;
  checkin_method: string | null;
  checked_in_at: string | null;
}
interface OccurrenceOption {
  id: string;
  start_at: string;
  registered_count: number;
}
interface ManageOccurrence {
  occurrence_id: string;
  event_title: string;
  start_at: string;
  occurrences: OccurrenceOption[];
  checkin_code: string | null;
  checkin_url: string;
  qr_svg: string;
  registered_count: number;
  attended_count: number;
  attendees: Attendee[];
}

export default function CheckinManage() {
  return (
    <RoleGate allow={["partner_admin", "partner_member", "admin", "super_admin"]}>
      <ManagePanel />
    </RoleGate>
  );
}

function ManagePanel() {
  const { occurrenceId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState<ManageOccurrence | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await apiFetch<ManageOccurrence>(`/occurrences/${occurrenceId}/manage`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    }
  }, [occurrenceId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function mark(registration_id: string, status: "attended" | "no_show") {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/occurrences/${occurrenceId}/attendance`, {
        method: "POST",
        body: JSON.stringify({ registration_id, status }),
      });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return (
      <main className="mx-auto max-w-2xl p-6">
        {error ? <p className="text-sm text-destructive">{error}</p> : <p>Chargement…</p>}
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-6">
      <header className="space-y-2 border-b pb-3">
        <h1 className="text-xl font-bold">Check-in — {data.event_title}</h1>
        {data.occurrences.length > 1 ? (
          <label className="flex items-center gap-2 text-sm">
            Date
            <select
              value={data.occurrence_id}
              onChange={(e) => navigate(`/occurrence/${e.target.value}/checkin`)}
              className="rounded-md border p-1"
            >
              {data.occurrences.map((o) => (
                <option key={o.id} value={o.id}>
                  {new Date(o.start_at).toLocaleString()} — {o.registered_count} inscrit(s)
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="text-sm text-muted-foreground">
            {new Date(data.start_at).toLocaleString()}
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          {data.attended_count}/{data.registered_count} présents
        </p>
      </header>

      <section className="flex flex-col items-center gap-2 rounded-md border p-4">
        <p className="text-sm font-medium">QR de check-in (à afficher à l'entrée)</p>
        <img src={data.qr_svg} alt="QR check-in" className="h-48 w-48" />
        <p className="break-all text-xs text-muted-foreground">{data.checkin_url}</p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Inscrits</h2>
        {data.attendees.length === 0 && (
          <p className="text-sm text-muted-foreground">Aucun inscrit.</p>
        )}
        {data.attendees.map((a) => (
          <div
            key={a.registration_id}
            className="flex items-center justify-between gap-2 rounded-md border p-2"
          >
            <div className="text-sm">
              <div className="font-medium">{a.name ?? a.email ?? "—"}</div>
              <div className="text-muted-foreground">
                {a.email} ·{" "}
                <span
                  className={
                    a.attendance_status === "attended" ? "text-primary" : "text-muted-foreground"
                  }
                >
                  {a.attendance_status}
                </span>
                {a.attendance_status === "attended" && a.checkin_method && (
                  <span className="ml-1 rounded bg-secondary px-1.5 py-0.5 text-xs">
                    {a.checkin_method === "qr" ? "QR" : "manuel"}
                  </span>
                )}
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={busy || a.attendance_status === "attended"}
                onClick={() => void mark(a.registration_id, "attended")}
              >
                Présent
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void mark(a.registration_id, "no_show")}
              >
                Absent
              </Button>
            </div>
          </div>
        ))}
        <Button size="sm" variant="ghost" onClick={() => void load()}>
          Recharger
        </Button>
      </section>

      {error && <p className="text-sm text-destructive">{error}</p>}
    </main>
  );
}
