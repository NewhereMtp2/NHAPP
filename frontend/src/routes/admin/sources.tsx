import { Link } from "react-router";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { type Column, ResponsiveTable } from "@/components/ui/responsive-table";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import { type Source, useAdminSources, useRunSource } from "@/lib/queries";
import { useFormat } from "@/lib/use-format";

// Back-office view of the configured ingestion sources (ADR-036): status, schedule, scraped counts,
// and a one-click idempotent run. Runs feed the moderation queue (/admin/scraping).
export default function AdminSourcesRoute() {
  const { t } = useTranslation();
  const f = useFormat();
  const sources = useAdminSources();
  const run = useRunSource();
  const rows = sources.data ?? [];

  function launch(id: string) {
    run.mutate(id, {
      onSuccess: (ingested) =>
        toast.success(
          ingested.length > 0
            ? t("admin.sources.ranToast", { count: ingested.length })
            : t("admin.sources.upToDate"),
        ),
      onError: (err) => toast.error(errorMessage(err)),
    });
  }

  const columns: Column<Source>[] = [
    {
      key: "name",
      header: t("admin.sources.source"),
      cell: (s) => (
        <div className="min-w-0">
          <div className="font-serif text-base leading-tight">{s.name}</div>
          {s.dataset_id && (
            <div className="truncate font-mono text-xs text-muted-foreground">
              {s.dataset_id}
              {s.where ? ` · ${s.where}` : ""}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "type",
      header: t("admin.sources.type"),
      cell: (s) => (
        <Badge variant="outline" className="font-mono font-normal">
          {s.type} · {s.adapter_key}
        </Badge>
      ),
    },
    {
      key: "status",
      header: t("field.status"),
      cell: (s) =>
        s.is_active ? (
          <Badge className="border-transparent bg-success/15 text-success">
            {t("admin.sources.active")}
          </Badge>
        ) : (
          <Badge variant="secondary">{t("admin.sources.inactive")}</Badge>
        ),
    },
    {
      key: "schedule",
      header: t("admin.sources.schedule"),
      cell: (s) =>
        s.schedule ? (
          <span className="font-mono text-xs">{s.schedule}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      key: "last_run",
      header: t("admin.sources.lastRun"),
      cell: (s) =>
        s.last_run_at ? (
          f.dateTime(s.last_run_at)
        ) : (
          <span className="text-muted-foreground">{t("admin.sources.never")}</span>
        ),
    },
    {
      key: "scraped",
      header: t("admin.sources.imported"),
      cell: (s) => (
        <span>
          {s.total_scraped}
          {s.pending_scraped > 0 && (
            <span className="text-muted-foreground">
              {" "}
              ({t("admin.sources.awaitingCount", { count: s.pending_scraped })})
            </span>
          )}
        </span>
      ),
    },
    {
      key: "action",
      header: "",
      cell: (s) => (
        <Button
          size="sm"
          disabled={run.isPending}
          onClick={() => launch(s.id)}
        >
          {run.isPending && run.variables === s.id
            ? t("admin.sources.running")
            : t("admin.sources.run")}
        </Button>
      ),
    },
  ];

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-serif text-3xl">{t("admin.sources.title")}</h1>
        <Button asChild size="sm" variant="ghost">
          <Link to="/admin/scraping">{t("admin.sources.queueLink")}</Link>
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        {t("admin.sources.detail")}
      </p>

      {sources.error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(sources.error)}
        </p>
      )}

      <Card className="p-3">
        <ResponsiveTable
          columns={columns}
          rows={rows}
          getRowKey={(s) => s.id}
          empty={t("admin.sources.empty")}
        />
      </Card>
    </section>
  );
}
