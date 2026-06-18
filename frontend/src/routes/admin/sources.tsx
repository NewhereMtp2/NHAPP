import { Link } from "react-router";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { type Column, ResponsiveTable } from "@/components/ui/responsive-table";
import { errorMessage } from "@/lib/errors";
import { type Source, useAdminSources, useRunSource } from "@/lib/queries";

// Back-office view of the configured ingestion sources (ADR-036): status, schedule, scraped counts,
// and a one-click idempotent run. Runs feed the moderation queue (/admin/scraping).
export default function AdminSourcesRoute() {
  const sources = useAdminSources();
  const run = useRunSource();
  const rows = sources.data ?? [];

  function launch(id: string) {
    run.mutate(id, {
      onSuccess: (ingested) =>
        toast.success(
          ingested.length > 0
            ? `${ingested.length} nouvel(le)(s) événement(s) ajouté(s) à la file`
            : "Aucun nouvel événement (déjà à jour)",
        ),
      onError: (err) => toast.error(errorMessage(err)),
    });
  }

  const columns: Column<Source>[] = [
    {
      key: "name",
      header: "Source",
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
      header: "Type",
      cell: (s) => (
        <Badge variant="outline" className="font-mono font-normal">
          {s.type} · {s.adapter_key}
        </Badge>
      ),
    },
    {
      key: "status",
      header: "Statut",
      cell: (s) =>
        s.is_active ? (
          <Badge className="border-transparent bg-success/15 text-success">Active</Badge>
        ) : (
          <Badge variant="secondary">Inactive</Badge>
        ),
    },
    {
      key: "schedule",
      header: "Planification",
      cell: (s) =>
        s.schedule ? (
          <span className="font-mono text-xs">{s.schedule}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      key: "last_run",
      header: "Dernier run",
      cell: (s) =>
        s.last_run_at ? (
          new Date(s.last_run_at).toLocaleString()
        ) : (
          <span className="text-muted-foreground">jamais</span>
        ),
    },
    {
      key: "scraped",
      header: "Scrappés",
      cell: (s) => (
        <span>
          {s.total_scraped}
          {s.pending_scraped > 0 && (
            <span className="text-muted-foreground"> ({s.pending_scraped} en attente)</span>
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
          {run.isPending && run.variables === s.id ? "Lancement…" : "Lancer"}
        </Button>
      ),
    },
  ];

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-serif text-3xl">Sources d'ingestion</h1>
        <Button asChild size="sm" variant="ghost">
          <Link to="/admin/scraping">File de modération</Link>
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        Les sources configurées (ADR-036). Lancer une source est idempotent : les événements déjà
        ingérés sont ignorés. Les candidats atterrissent dans la file de modération.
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
          empty="Aucune source configurée."
        />
      </Card>
    </section>
  );
}
