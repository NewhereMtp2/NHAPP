import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  type OccurrenceMatchStats,
  useMatchingOccurrences,
  useMemberMatches,
  useSendOccurrenceInvites,
} from "@/lib/queries";
import { useFormat } from "@/lib/use-format";
import { useVocabulary } from "@/lib/use-vocabulary";

// Post-event match-prompt email status for one occurrence, derived from prompted vs. eligible
// (matchable AND attended). No new DB data — `prompted`/`matchable_attended` come from prompted_at.
function PromptStatus({ r }: { r: OccurrenceMatchStats }) {
  const { t } = useTranslation();
  if (r.matchable_attended === 0)
    return <span className="text-muted-foreground">—</span>;
  const count = `${r.prompted}/${r.matchable_attended}`;
  if (r.prompted === 0)
    return <Badge variant="secondary">{t("admin.matching.notPrompted")} {count}</Badge>;
  if (r.prompted < r.matchable_attended)
    return <Badge variant="outline">{t("admin.matching.partial")} {count}</Badge>;
  return (
    <Badge className="border-transparent bg-success/15 text-success">
      {t("admin.matching.sent")} {count}
    </Badge>
  );
}

function OccurrenceFunnel() {
  const { t } = useTranslation();
  const { data, error, isLoading } = useMatchingOccurrences();
  const send = useSendOccurrenceInvites();
  if (error)
    return <p className="text-sm text-destructive">{errorMessage(error)}</p>;
  if (isLoading) return <p className="text-sm text-muted-foreground">{t("state.loading")}</p>;

  function launch(r: OccurrenceMatchStats) {
    send.mutate(r.occurrence_id, {
      onSuccess: ({ sent }) =>
        toast.success(
          sent > 0
            ? t("admin.matching.sentToast", { count: sent })
            : t("admin.matching.nothingToSend"),
        ),
      onError: (err) => toast.error(errorMessage(err)),
    });
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-muted-foreground">
          <tr>
            <th className="p-2">{t("admin.matching.col.event")}</th>
            <th className="p-2">{t("admin.matching.col.participants")}</th>
            <th className="p-2">{t("admin.matching.col.matchable")}</th>
            <th className="p-2">{t("admin.matching.col.intents")}</th>
            <th className="p-2">{t("admin.matching.col.matches")}</th>
            <th className="p-2">{t("admin.matching.col.conversion")}</th>
            <th className="p-2">{t("admin.matching.col.emails")}</th>
            <th className="p-2"></th>
          </tr>
        </thead>
        <tbody>
          {(data ?? []).map((r) => {
            // Idempotent: only actionable on a past occurrence with unprompted eligible attendees.
            const canSend = r.is_past && r.matchable_attended > r.prompted;
            const sending = send.isPending && send.variables === r.occurrence_id;
            return (
              <tr key={r.occurrence_id} className="border-t">
                <td className="p-2 font-medium">{r.event_title}</td>
                <td className="p-2">{r.participants}</td>
                <td className="p-2">{r.matchable}</td>
                <td className="p-2">{r.intents}</td>
                <td className="p-2">{r.matches}</td>
                <td className="p-2">{Math.round(r.conversion * 100)}%</td>
                <td className="p-2">
                  <PromptStatus r={r} />
                </td>
                <td className="p-2 text-right">
                  {r.matchable_attended > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!canSend || send.isPending}
                      onClick={() => launch(r)}
                    >
                      {sending
                        ? t("admin.matching.sending")
                        : r.prompted > 0
                          ? t("admin.matching.resend")
                          : t("admin.matching.sendPrompts")}
                    </Button>
                  )}
                </td>
              </tr>
            );
          })}
          {(data ?? []).length === 0 && (
            <tr>
              <td colSpan={8} className="p-2 text-muted-foreground">
                {t("admin.matching.noParticipants")}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function MemberMatchesTable() {
  const { t } = useTranslation();
  const f = useFormat();
  const vocab = useVocabulary();
  const { data, error, isLoading } = useMemberMatches();
  if (error)
    return <p className="text-sm text-destructive">{errorMessage(error)}</p>;
  if (isLoading) return <p className="text-sm text-muted-foreground">{t("state.loading")}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-muted-foreground">
          <tr>
            <th className="p-2">{t("admin.matching.col.memberA")}</th>
            <th className="p-2">{t("admin.matching.col.memberB")}</th>
            <th className="p-2">{t("admin.matching.col.type")}</th>
            <th className="p-2">{t("admin.matching.col.event")}</th>
            <th className="p-2">{t("field.date")}</th>
          </tr>
        </thead>
        <tbody>
          {(data ?? []).map((m) => (
            <tr key={m.match_id} className="border-t">
              <td className="p-2 font-medium">
                {m.a_name}
                {!m.a_is_account && (
                  <span className="ml-1 text-xs text-muted-foreground">
                    ({t("admin.anonymous")})
                  </span>
                )}
              </td>
              <td className="p-2 font-medium">
                {m.b_name}
                {!m.b_is_account && (
                  <span className="ml-1 text-xs text-muted-foreground">
                    ({t("admin.anonymous")})
                  </span>
                )}
              </td>
              <td className="p-2">
                {/* Admin sees each side's real choice, then the type members are shown
                    ("Ami" on a mismatch, ADR-024). */}
                <div className="flex items-center gap-1.5">
                  <span className="text-muted-foreground">
                    {vocab.label("relationship", m.type_a)} /{" "}
                    {vocab.label("relationship", m.type_b)}
                  </span>
                  {m.type_a !== m.type_b && (
                    <>
                      <span className="text-muted-foreground">→</span>
                      <Badge variant="secondary" className="font-normal">
                        {vocab.label("relationship", m.display_type)}
                      </Badge>
                    </>
                  )}
                </div>
              </td>
              <td className="p-2">{m.event_title}</td>
              <td className="p-2 whitespace-nowrap text-muted-foreground">
                {f.date(m.matched_at)}
              </td>
            </tr>
          ))}
          {(data ?? []).length === 0 && (
            <tr>
              <td colSpan={5} className="p-2 text-muted-foreground">
                {t("admin.matching.noMatches")}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function AdminMatching() {
  const { t } = useTranslation();
  return (
    <Tabs defaultValue="funnel" className="space-y-3">
      <TabsList>
        <TabsTrigger value="funnel">{t("admin.matching.tab.byEvent")}</TabsTrigger>
        <TabsTrigger value="matches">{t("admin.matching.tab.matches")}</TabsTrigger>
      </TabsList>
      <TabsContent value="funnel" className="space-y-2">
        <p className="text-sm text-muted-foreground">
          Funnel par occurrence : participants → matchables → intentions → matches réciproques. La
          colonne « Emails matching » indique si les invitations à matcher ont été envoyées ; le
          bouton les lance manuellement pour un événement passé (idempotent).
        </p>
        <OccurrenceFunnel />
      </TabsContent>
      <TabsContent value="matches" className="space-y-2">
        <p className="text-sm text-muted-foreground">
          Le détail de chaque match réciproque (qui ↔ qui), tous événements confondus — partenaires
          inclus.
        </p>
        <MemberMatchesTable />
      </TabsContent>
    </Tabs>
  );
}
