import { errorMessage } from "@/lib/errors";
import { type AdminMetrics, useAdminDashboard } from "@/lib/queries";

function euros(cents: number): string {
  return `${(cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2 })} €`;
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-md border p-3">
      <div className="text-2xl font-semibold">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{children}</div>
    </section>
  );
}

export function AdminDashboard() {
  const { data, error, isLoading } = useAdminDashboard();
  if (error)
    return <p className="text-sm text-destructive">{errorMessage(error)}</p>;
  if (isLoading || !data)
    return <p className="text-sm text-muted-foreground">Chargement…</p>;
  const m: AdminMetrics = data;

  return (
    <div className="space-y-5">
      <Group title="Membres & abonnements">
        <Stat label="Membres" value={m.members_total} />
        <Stat label="Nouveaux (30j)" value={m.members_new_30d} />
        <Stat label="Abonnés actifs" value={m.subs_active} />
        <Stat
          label="Mensuel / 6 mois"
          value={`${m.subs_active_monthly} / ${m.subs_active_semiannual}`}
        />
      </Group>
      <Group title="Revenu billets">
        <Stat label="Total" value={euros(m.ticket_revenue_cents_total)} />
        <Stat label="30 derniers jours" value={euros(m.ticket_revenue_cents_30d)} />
      </Group>
      <Group title="Événements">
        <Stat label="Publiés" value={m.events_published} />
        <Stat label="Dates à venir" value={m.occurrences_upcoming} />
        <Stat label="Inscriptions" value={m.registrations_total} />
        <Stat label="Présents" value={m.attended_total} />
        <Stat label="Complets" value={m.occurrences_sold_out} />
      </Group>
      <Group title="Services, produits & rencontres">
        <Stat label="Services & Produits publiés" value={m.offers_published} />
        <Stat label="Rédemptions" value={m.offer_redemptions_total} />
        <Stat label="Intents" value={m.match_intents_total} />
        <Stat label="Matches" value={m.matches_total} />
      </Group>
      <Group title="Pilotage">
        <Stat label="File ingestion" value={m.ingestion_pending} />
        <Stat label="Doublons" value={m.ingestion_duplicates} />
        <Stat label="Signalements" value={m.reports_open} />
        <Stat
          label="Notifs envoyées / échec (30j)"
          value={`${m.notifications_sent_30d} / ${m.notifications_failed_30d}`}
        />
      </Group>
    </div>
  );
}
