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
import { UserAvatar } from "@/components/ui/user-avatar";
import { errorMessage } from "@/lib/errors";
import {
  useCancelOccurrence,
  useMarkAttendance,
  useOccurrenceManage,
  useSendMatchPrompts,
} from "@/lib/queries";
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
  const { occurrenceId = "" } = useParams();
  const navigate = useNavigate();
  const { hasRole } = useAuth();
  const manage = useOccurrenceManage(occurrenceId);
  const mark = useMarkAttendance(occurrenceId);
  const prompts = useSendMatchPrompts(occurrenceId);
  const cancelOccurrence = useCancelOccurrence(occurrenceId);
  const isAdmin = hasRole("admin") || hasRole("super_admin");

  const data = manage.data;
  const failure =
    manage.error ?? mark.error ?? prompts.error ?? cancelOccurrence.error;
  const error = failure ? errorMessage(failure) : null;

  function doCancelOccurrence() {
    if (
      !window.confirm(
        "Annuler définitivement cette date ? Les inscrits seront notifiés et les billets payés marqués remboursables.",
      )
    )
      return;
    cancelOccurrence.mutate();
  }

  if (!data) {
    return (
      <main className="mx-auto max-w-2xl space-y-4 p-6">
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2"
          onClick={() => navigate(-1)}
        >
          <ArrowLeft className="mr-1.5 size-4" /> Retour
        </Button>
        {error ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : (
          <p>Chargement…</p>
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
        <ArrowLeft className="mr-1.5 size-4" /> Retour
      </Button>
      <header className="space-y-2 border-b pb-3">
        <h1 className="font-serif text-2xl">Check-in — {data.event_title}</h1>
        {data.occurrences.length > 1 ? (
          <label className="flex items-center gap-2 text-sm">
            Date
            <Select
              value={data.occurrence_id}
              onValueChange={(v) => navigate(`/occurrence/${v}/checkin`)}
            >
              <SelectTrigger className="w-auto min-w-64" aria-label="Date">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {data.occurrences.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {new Date(o.start_at).toLocaleString()} —{" "}
                    {o.registered_count} inscrit(s)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        ) : (
          <p className="text-sm text-muted-foreground">
            {new Date(data.start_at).toLocaleString()}
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          {data.attended_count}/{data.registered_count} présents
        </p>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={prompts.isPending}
            onClick={() => prompts.mutate()}
          >
            Lancer les rencontres
          </Button>
          {prompts.isSuccess && (
            <span className="text-xs text-muted-foreground">
              {prompts.data.sent} participant(s) prévenu(s)
            </span>
          )}
          {isAdmin && (
            <Button
              size="sm"
              variant="destructive"
              disabled={cancelOccurrence.isPending}
              onClick={doCancelOccurrence}
            >
              Annuler cette date
            </Button>
          )}
          {cancelOccurrence.isSuccess && (
            <span className="text-xs text-muted-foreground">
              Date annulée ({cancelOccurrence.data.notified} prévenu(s))
            </span>
          )}
        </div>
      </header>

      <section className="flex flex-col items-center gap-2 rounded-md border p-4">
        <p className="text-sm font-medium">
          QR de check-in (à afficher à l'entrée)
        </p>
        <img src={data.qr_svg} alt="QR check-in" className="h-48 w-48" />
        <p className="break-all text-xs text-muted-foreground">
          {data.checkin_url}
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Inscrits</h2>
        {data.attendees.length === 0 && (
          <EmptyState
            icon={Users}
            title="Aucun inscrit"
            description="Personne n'est encore inscrit à cette date. Le QR ci-dessus permet le check-in."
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
                  <PersonLink userId={a.user_id} name={a.name ?? a.email ?? "—"} />
                  <span className="rounded bg-secondary px-1.5 py-0.5 text-xs font-normal">
                    {a.access === "paid" ? "Payé" : "Gratuit"}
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
                    {a.attendance_status}
                  </span>
                  {a.attendance_status === "attended" && a.checkin_method && (
                    <span className="ml-1 rounded bg-secondary px-1.5 py-0.5 text-xs">
                      {a.checkin_method === "qr" ? "QR" : "manuel"}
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
                Présent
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
                Absent
              </Button>
            </div>
          </div>
        ))}
        <Button size="sm" variant="ghost" onClick={() => void manage.refetch()}>
          Recharger
        </Button>
      </section>

      {error && <p className="text-sm text-destructive">{error}</p>}
    </main>
  );
}
