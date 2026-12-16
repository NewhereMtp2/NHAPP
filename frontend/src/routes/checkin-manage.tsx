import { useState } from "react";
import { ArrowLeft, Users } from "lucide-react";
import { useNavigate, useParams } from "react-router";

import { RoleGate } from "@/components/role-gate";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PersonLink } from "@/components/ui/person-link";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PartnerCausedCheckbox } from "@/components/admin/partner-caused-checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { UserAvatar } from "@/components/ui/user-avatar";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  useCancelOccurrence,
  useMarkAttendance,
  useOccurrenceManage,
  useSendMatchPrompts,
} from "@/lib/queries";
import { useFormat } from "@/lib/use-format";
import { useVocabulary } from "@/lib/use-vocabulary";
import { useAuth } from "@/providers/auth";

export default function CheckinManage() {
  return (
    <RoleGate
      allow={["partner_admin", "partner_member", "admin", "super_admin"]}
    >
      <ManagePanel />
    </RoleGate>
  );
}

function ManagePanel() {
  const { t } = useTranslation();
  const f = useFormat();
  const vocab = useVocabulary();
  const { occurrenceId = "" } = useParams();
  const navigate = useNavigate();
  const { hasRole } = useAuth();
  const manage = useOccurrenceManage(occurrenceId);
  const mark = useMarkAttendance(occurrenceId);
  const prompts = useSendMatchPrompts(occurrenceId);
  const cancelOccurrence = useCancelOccurrence(occurrenceId);
  const [partnerCaused, setPartnerCaused] = useState(false);
  const isAdmin = hasRole("admin") || hasRole("super_admin");

  const data = manage.data;
  const failure =
    manage.error ?? mark.error ?? prompts.error ?? cancelOccurrence.error;
  const error = failure ? errorMessage(failure) : null;

  if (!data) {
    return (
      <main className="mx-auto max-w-2xl space-y-4 p-6">
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2"
          onClick={() => navigate(-1)}
        >
          <ArrowLeft className="mr-1.5 size-4" /> {t("action.back")}
        </Button>
        {error ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : (
          <p>{t("state.loading")}</p>
        )}
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-6">
      <Button
        variant="ghost"
        size="sm"
        className="-ml-2"
        onClick={() => navigate(-1)}
      >
        <ArrowLeft className="mr-1.5 size-4" /> {t("action.back")}
      </Button>
      <header className="space-y-2 border-b pb-3">
        <h1 className="font-serif text-2xl">
          {t("checkin.title")} — {data.event_title}
        </h1>
        {data.occurrences.length > 1 ? (
          <label className="flex items-center gap-2 text-sm">
            {t("field.date")}
            <Select
              value={data.occurrence_id}
              onValueChange={(v) => navigate(`/occurrence/${v}/checkin`)}
            >
              <SelectTrigger
                className="w-auto min-w-64"
                aria-label={t("field.date")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {data.occurrences.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {f.dateTime(o.start_at)} —{" "}
                    {t("checkin.registeredCount", {
                      count: o.registered_count,
                    })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        ) : (
          <p className="text-sm text-muted-foreground">
            {f.dateTime(data.start_at)}
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          {t("checkin.attendedCount", {
            attended: data.attended_count,
            total: data.registered_count,
          })}
        </p>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={prompts.isPending}
            onClick={() => prompts.mutate()}
          >
            {t("checkin.startMatching")}
          </Button>
          {prompts.isSuccess && (
            <span className="text-xs text-muted-foreground">
              {t("checkin.prompted", { count: prompts.data.sent })}
            </span>
          )}
          {isAdmin && (
            <ConfirmDialog
              trigger={
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={cancelOccurrence.isPending}
                >
                  {t("checkin.cancelDate")}
                </Button>
              }
              title={t("checkin.cancelDate.title")}
              description={
                <>
                  {t("checkin.cancelDate.detail")}
                  <PartnerCausedCheckbox
                    checked={partnerCaused}
                    onChange={setPartnerCaused}
                  />
                </>
              }
              confirmLabel={t("checkin.cancelDate")}
              destructive
              onConfirm={() => cancelOccurrence.mutate(partnerCaused)}
            />
          )}
          {cancelOccurrence.isSuccess && (
            <span className="text-xs text-muted-foreground">
              {t("checkin.cancelled", {
                count: cancelOccurrence.data.notified,
              })}
            </span>
          )}
        </div>
      </header>

      <section className="flex flex-col items-center gap-2 rounded-md border p-4">
        <p className="text-sm font-medium">{t("checkin.qrTitle")}</p>
        <img src={data.qr_svg} alt={t("checkin.qrAlt")} className="h-48 w-48" />
        <p className="break-all text-xs text-muted-foreground">
          {data.checkin_url}
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl">{t("checkin.attendees")}</h2>
        {data.attendees.length === 0 && (
          <EmptyState
            icon={Users}
            title={t("checkin.empty.title")}
            description={t("checkin.empty.detail")}
          />
        )}
        {data.attendees.map((a) => (
          <div
            key={a.participant_id}
            className="flex items-center justify-between gap-2 rounded-md border p-2"
          >
            <div className="flex items-center gap-2.5 text-sm">
              <UserAvatar name={a.name ?? a.email ?? "?"} src={a.avatar_url} />
              <div>
                <div className="flex items-center gap-1.5 font-medium">
                  <PersonLink
                    userId={a.user_id}
                    name={a.name ?? a.email ?? "—"}
                  />
                  <span className="rounded bg-secondary px-1.5 py-0.5 text-xs font-normal">
                    {a.access === "paid"
                      ? t("checkin.paid")
                      : t("checkin.free")}
                  </span>
                </div>
                <div className="text-muted-foreground">
                  {a.email} ·{" "}
                  <span
                    className={
                      a.attendance_status === "attended"
                        ? "text-primary"
                        : "text-muted-foreground"
                    }
                  >
                    {vocab.label("attendance", a.attendance_status)}
                  </span>
                  {a.attendance_status === "attended" && a.checkin_method && (
                    <span className="ml-1 rounded bg-secondary px-1.5 py-0.5 text-xs">
                      {a.checkin_method === "qr"
                        ? "QR"
                        : t("checkin.methodManual")}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={mark.isPending || a.attendance_status === "attended"}
                onClick={() =>
                  mark.mutate({
                    participant_id: a.participant_id,
                    status: "attended",
                  })
                }
              >
                {t("checkin.present")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={mark.isPending}
                onClick={() =>
                  mark.mutate({
                    participant_id: a.participant_id,
                    status: "no_show",
                  })
                }
              >
                {t("checkin.absent")}
              </Button>
            </div>
          </div>
        ))}
        <Button size="sm" variant="ghost" onClick={() => void manage.refetch()}>
          {t("checkin.reload")}
        </Button>
      </section>

      {error && <p className="text-sm text-destructive">{error}</p>}
    </main>
  );
}
