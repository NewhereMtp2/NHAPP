import { useState } from "react";

import { errorMessage } from "@/lib/errors";
import {
  useEventRevenue,
  usePaymentSummary,
  useSubscriptions,
} from "@/lib/queries";

function euros(cents: number): string {
  return `${(cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2 })} €`;
}

function SummaryCard() {
  const { data } = usePaymentSummary();
  if (!data) return null;
  return (
    <div className="grid grid-cols-2 gap-2 rounded-md border p-3 text-sm sm:grid-cols-4">
      <div>
        <div className="text-lg font-semibold">{euros(data.gross_cents)}</div>
        <div className="text-xs text-muted-foreground">Brut billets</div>
      </div>
      <div>
        <div className="text-lg font-semibold">{euros(data.refunded_cents)}</div>
        <div className="text-xs text-muted-foreground">Remboursé</div>
      </div>
      <div>
        <div className="text-lg font-semibold">{euros(data.net_cents)}</div>
        <div className="text-xs text-muted-foreground">Net</div>
      </div>
      <div>
        <div className="text-lg font-semibold">{euros(data.gross_cents_30d)}</div>
        <div className="text-xs text-muted-foreground">Brut 30j</div>
      </div>
      <div className="col-span-2 text-xs text-muted-foreground sm:col-span-4">
        Abonnements :{" "}
        {data.subscriptions
          .map((s) => `${s.plan}/${s.status} ×${s.count}`)
          .join(" · ") || "—"}
      </div>
    </div>
  );
}

function EventRevenueTable() {
  const { data, error, isLoading } = useEventRevenue();
  if (error)
    return <p className="text-sm text-destructive">{errorMessage(error)}</p>;
  if (isLoading) return <p className="text-sm text-muted-foreground">Chargement…</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-muted-foreground">
          <tr>
            <th className="p-2">Événement</th>
            <th className="p-2">Date</th>
            <th className="p-2">Billets</th>
            <th className="p-2">Remb.</th>
            <th className="p-2">Brut</th>
            <th className="p-2">Net</th>
          </tr>
        </thead>
        <tbody>
          {(data ?? []).map((r) => (
            <tr key={r.occurrence_id} className="border-t">
              <td className="p-2 font-medium">{r.event_title}</td>
              <td className="p-2 whitespace-nowrap text-muted-foreground">
                {new Date(r.start_at).toLocaleDateString("fr-FR")}
              </td>
              <td className="p-2">{r.tickets_paid}</td>
              <td className="p-2">{r.tickets_refunded}</td>
              <td className="p-2">{euros(r.gross_cents)}</td>
              <td className="p-2">{euros(r.net_cents)}</td>
            </tr>
          ))}
          {(data ?? []).length === 0 && (
            <tr>
              <td colSpan={6} className="p-2 text-muted-foreground">
                Aucune vente.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function SubscriptionsTable() {
  const { data, error, isLoading } = useSubscriptions();
  if (error)
    return <p className="text-sm text-destructive">{errorMessage(error)}</p>;
  if (isLoading) return <p className="text-sm text-muted-foreground">Chargement…</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-muted-foreground">
          <tr>
            <th className="p-2">Email</th>
            <th className="p-2">Plan</th>
            <th className="p-2">Statut</th>
            <th className="p-2">Échéance</th>
            <th className="p-2">Promo</th>
          </tr>
        </thead>
        <tbody>
          {(data ?? []).map((s) => (
            <tr key={`${s.user_id}-${s.plan}`} className="border-t">
              <td className="p-2 font-medium">{s.email}</td>
              <td className="p-2">{s.plan}</td>
              <td className="p-2">{s.status}</td>
              <td className="p-2 text-muted-foreground">
                {s.current_period_end
                  ? new Date(s.current_period_end).toLocaleDateString("fr-FR")
                  : "—"}
              </td>
              <td className="p-2 text-muted-foreground">{s.promo_code ?? "—"}</td>
            </tr>
          ))}
          {(data ?? []).length === 0 && (
            <tr>
              <td colSpan={5} className="p-2 text-muted-foreground">
                Aucun abonnement.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function AdminPayments() {
  const [view, setView] = useState<"events" | "subs">("events");
  return (
    <div className="space-y-3">
      <SummaryCard />
      <div className="flex gap-2 text-sm">
        <button
          onClick={() => setView("events")}
          className={view === "events" ? "font-semibold underline" : "text-muted-foreground"}
        >
          Par événement
        </button>
        <button
          onClick={() => setView("subs")}
          className={view === "subs" ? "font-semibold underline" : "text-muted-foreground"}
        >
          Abonnements
        </button>
      </div>
      {view === "events" ? <EventRevenueTable /> : <SubscriptionsTable />}
    </div>
  );
}
