import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import { type AdminMetrics, useAdminDashboard } from "@/lib/queries";
import { useFormat } from "@/lib/use-format";

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-md border p-3">
      <div className="text-2xl font-semibold">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

function Group({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{children}</div>
    </section>
  );
}

export function AdminDashboard() {
  const { t } = useTranslation();
  const f = useFormat();
  const { data, error, isLoading } = useAdminDashboard();
  if (error)
    return <p className="text-sm text-destructive">{errorMessage(error)}</p>;
  if (isLoading || !data)
    return (
      <p className="text-sm text-muted-foreground">{t("state.loading")}</p>
    );
  const m: AdminMetrics = data;

  return (
    <div className="space-y-5">
      <Group title={t("admin.group.members")}>
        <Stat label={t("admin.kpi.members")} value={m.members_total} />
        <Stat label={t("admin.kpi.newMembers30d")} value={m.members_new_30d} />
        <Stat label={t("admin.kpi.subscribers")} value={m.subs_active} />
        <Stat
          label={t("admin.kpi.planSplit")}
          value={`${m.subs_active_monthly} / ${m.subs_active_semiannual}`}
        />
      </Group>
      <Group title={t("admin.group.ticketRevenue")}>
        <Stat
          label={t("admin.kpi.total")}
          value={f.price(m.ticket_revenue_cents_total)}
        />
        <Stat
          label={t("admin.kpi.last30d")}
          value={f.price(m.ticket_revenue_cents_30d)}
        />
      </Group>
      <Group title={t("admin.group.events")}>
        <Stat label={t("admin.kpi.published")} value={m.events_published} />
        <Stat
          label={t("admin.kpi.upcomingDates")}
          value={m.occurrences_upcoming}
        />
        <Stat
          label={t("admin.kpi.registrations")}
          value={m.registrations_total}
        />
        <Stat label={t("admin.kpi.attended")} value={m.attended_total} />
        <Stat label={t("admin.kpi.soldOut")} value={m.occurrences_sold_out} />
      </Group>
      <Group title={t("admin.group.offersMatching")}>
        <Stat label={t("admin.kpi.offers")} value={m.offers_published} />
        <Stat
          label={t("admin.kpi.redemptions")}
          value={m.offer_redemptions_total}
        />
        <Stat label={t("admin.kpi.intents")} value={m.match_intents_total} />
        <Stat label={t("admin.kpi.matches")} value={m.matches_total} />
      </Group>
      <Group title={t("admin.group.ops")}>
        <Stat label={t("admin.kpi.ingestQueue")} value={m.ingestion_pending} />
        <Stat
          label={t("admin.kpi.duplicates")}
          value={m.ingestion_duplicates}
        />
        <Stat label={t("admin.kpi.reports")} value={m.reports_open} />
        <Stat
          label={t("admin.kpi.notifications30d")}
          value={`${m.notifications_sent_30d} / ${m.notifications_failed_30d}`}
        />
      </Group>
    </div>
  );
}
