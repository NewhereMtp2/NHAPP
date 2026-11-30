import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select-field";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  type AdminReport,
  useAdminReports,
  useResolveReport,
} from "@/lib/queries";
import { useFormat } from "@/lib/use-format";
import { useVocabulary } from "@/lib/use-vocabulary";

/**
 * The moderation queue (ADR-024/079).
 *
 * It used to be a wall of text: a report was listed and nothing could be done with it. Every row
 * now carries what it takes to decide — both parties by name, when, how many other reports that
 * account already has, and whether it is already suspended — plus the three outcomes.
 */
export default function AdminModerationRoute() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<"open" | "reviewed">("open");
  const reports = useAdminReports(tab);
  const [handling, setHandling] = useState<AdminReport | null>(null);
  const rows = reports.data ?? [];

  return (
    <section className="space-y-3">
      <h1 className="font-serif text-3xl">{t("admin.reports.title")}</h1>

      <Tabs value={tab} onValueChange={(v) => setTab(v as "open" | "reviewed")}>
        <TabsList>
          <TabsTrigger value="open">{t("admin.reports.tab.open")}</TabsTrigger>
          <TabsTrigger value="reviewed">
            {t("admin.reports.tab.done")}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {reports.error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(reports.error as unknown)}
        </p>
      )}

      {rows.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title={t("admin.reports.empty")}
          description={t("admin.reports.emptyHint")}
        />
      ) : (
        <div className="space-y-2">
          {rows.map((r) => (
            <ReportRow key={r.id} report={r} onHandle={() => setHandling(r)} />
          ))}
        </div>
      )}

      <ResolveDialog report={handling} onClose={() => setHandling(null)} />
    </section>
  );
}

function ReportRow({
  report: r,
  onHandle,
}: {
  report: AdminReport;
  onHandle: () => void;
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const vocab = useVocabulary();

  return (
    <Card className="flex flex-wrap items-start justify-between gap-3 p-3 text-sm shadow-sm">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          {/* The reported account, by name and clickable — the queue used to show an email and
              no way to look the person up (client audit 2026-08-17). */}
          <Link
            to={`/admin/members?member=${r.reported_user_id}`}
            className="font-serif text-lg leading-tight hover:underline"
          >
            {r.reported_name || r.reported_email}
          </Link>
          <Badge variant="secondary" className="font-sans font-normal">
            {vocab.label("reportReason", r.reason)}
          </Badge>
          {r.reported_account_status !== "active" && (
            <Badge variant="destructive" className="font-sans font-normal">
              {vocab.label("accountStatus", r.reported_account_status)}
            </Badge>
          )}
          {r.reports_against_user > 1 && (
            <Badge className="border-transparent bg-brand/15 font-sans font-normal text-brand-ink">
              {t("admin.reports.otherReports", {
                count: r.reports_against_user,
              })}
            </Badge>
          )}
        </div>
        <p className="text-muted-foreground">
          {t("admin.reports.reportedBy")}{" "}
          <span className="font-medium text-foreground">
            {r.reporter_name || r.reporter_email}
          </span>{" "}
          · {f.dateTimeLong(r.created_at)}
        </p>
        {r.details && <p className="whitespace-pre-line">{r.details}</p>}
        {r.status === "reviewed" && (
          <p className="text-xs text-muted-foreground">
            {vocab.label("reportAction", r.resolution)} ·{" "}
            {t("admin.reports.resolvedOn", { date: f.date(r.resolved_at) })}
            {r.resolution_note ? ` — ${r.resolution_note}` : ""}
          </p>
        )}
      </div>
      {r.status === "open" && (
        <Button size="sm" onClick={onHandle}>
          {t("admin.reports.handle")}
        </Button>
      )}
    </Card>
  );
}

function ResolveDialog({
  report,
  onClose,
}: {
  report: AdminReport | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const resolve = useResolveReport();

  return (
    <Dialog open={report !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t("admin.reports.handle")} — {report?.reported_name}
          </DialogTitle>
          <DialogDescription>{t("admin.reports.noteHint")}</DialogDescription>
        </DialogHeader>
        {report && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              resolve.mutate(
                {
                  id: report.id,
                  action: String(d.get("action")) as
                    | "dismiss"
                    | "warn"
                    | "suspend",
                  note: String(d.get("note") || ""),
                },
                {
                  onSuccess: () => {
                    toast.success(t("admin.reports.resolved"));
                    onClose();
                  },
                  onError: (err) => toast.error(errorMessage(err)),
                },
              );
            }}
          >
            <div className="space-y-1.5">
              <Label>{t("admin.reports.handle")}</Label>
              <SelectField
                name="action"
                ariaLabel={t("admin.reports.handle")}
                defaultValue="dismiss"
                className="w-full"
                options={[
                  {
                    value: "dismiss",
                    label: t("admin.reports.action.dismiss"),
                  },
                  { value: "warn", label: t("admin.reports.action.warn") },
                  {
                    value: "suspend",
                    label: t("admin.reports.action.suspend"),
                  },
                ]}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="resolve-note">{t("admin.reports.note")}</Label>
              <Textarea id="resolve-note" name="note" rows={3} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                {t("action.cancel")}
              </Button>
              <Button type="submit" disabled={resolve.isPending}>
                {t("action.confirm")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
