import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RELATIONSHIP_LABELS } from "@/lib/constants";
import { errorMessage } from "@/lib/errors";
import {
  type OccurrenceMatchStats,
  useMatchingOccurrences,
  useMemberMatches,
  useSendOccurrenceInvites,
} from "@/lib/queries";

// Post-event match-prompt email status for one occurrence, derived from prompted vs. eligible
// (matchable AND attended). No new DB data — `prompted`/`matchable_attended` come from prompted_at.
function PromptStatus({ r }: { r: OccurrenceMatchStats }) {
  if (r.matchable_attended === 0)
    return <span className="text-muted-foreground">—</span>;
  const count = `${r.prompted}/${r.matchable_attended}`;
  if (r.prompted === 0)
    return <Badge variant="secondary">Non envoyés {count}</Badge>;
  if (r.prompted < r.matchable_attended)
    return <Badge variant="outline">Partiel {count}</Badge>;
  return (
    <Badge className="border-transparent bg-success/15 text-success">
      Envoyés {count}
    </Badge>
  );
}

function OccurrenceFunnel() {
  const { data, error, isLoading } = useMatchingOccurrences();
  const send = useSendOccurrenceInvites();
  if (error)
    return <p className="text-sm text-destructive">{errorMessage(error)}</p>;
  if (isLoading) return <p className="text-sm text-muted-foreground">Chargement…</p>;

  function launch(r: OccurrenceMatchStats) {
    send.mutate(r.occurrence_id, {
      onSuccess: ({ sent }) =>
        toast.success(
          sent > 0
            ? `${sent} email(s) de matching envoyé(s)`
            : "Aucun envoi (tous déjà notifiés)",
        ),
      onError: (err) => toast.error(errorMessage(err)),
    });
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-muted-foreground">
          <tr>
            <th className="p-2">Événement</th>
            <th className="p-2">Participants</th>
            <th className="p-2">Matchables</th>
            <th className="p-2">Intents</th>
            <th className="p-2">Matches</th>
            <th className="p-2">Conversion</th>
            <th className="p-2">Emails matching</th>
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
                        ? "Envoi…"
                        : r.prompted > 0
                          ? "Relancer"
                          : "Lancer les emails"}
                    </Button>
                  )}
                </td>
              </tr>
            );
          })}
          {(data ?? []).length === 0 && (
            <tr>
              <td colSpan={8} className="p-2 text-muted-foreground">
                Aucun participant.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function MemberMatchesTable() {
  const { data, error, isLoading } = useMemberMatches();
  if (error)
    return <p className="text-sm text-destructive">{errorMessage(error)}</p>;
  if (isLoading) return <p className="text-sm text-muted-foreground">Chargement…</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-muted-foreground">
          <tr>
            <th className="p-2">Membre A</th>
            <th className="p-2">Membre B</th>
            <th className="p-2">Type</th>
            <th className="p-2">Événement</th>
            <th className="p-2">Date</th>
          </tr>
        </thead>
        <tbody>
          {(data ?? []).map((m) => (
            <tr key={m.match_id} className="border-t">
              <td className="p-2 font-medium">
                {m.a_name}
                {!m.a_is_account && (
                  <span className="ml-1 text-xs text-muted-foreground">(anon)</span>
                )}
              </td>
              <td className="p-2 font-medium">
                {m.b_name}
                {!m.b_is_account && (
                  <span className="ml-1 text-xs text-muted-foreground">(anon)</span>
                )}
              </td>
              <td className="p-2">
                {/* Admin sees each side's real choice, then the type members are shown
                    ("Ami" on a mismatch, ADR-024). */}
                <div className="flex items-center gap-1.5">
                  <span className="text-muted-foreground">
                    {RELATIONSHIP_LABELS[m.type_a] ?? m.type_a} /{" "}
                    {RELATIONSHIP_LABELS[m.type_b] ?? m.type_b}
                  </span>
                  {m.type_a !== m.type_b && (
                    <>
                      <span className="text-muted-foreground">→</span>
                      <Badge variant="secondary" className="font-normal">
                        {RELATIONSHIP_LABELS[m.display_type] ?? m.display_type}
                      </Badge>
                    </>
                  )}
                </div>
              </td>
              <td className="p-2">{m.event_title}</td>
              <td className="p-2 whitespace-nowrap text-muted-foreground">
                {new Date(m.matched_at).toLocaleDateString("fr-FR")}
              </td>
            </tr>
          ))}
          {(data ?? []).length === 0 && (
            <tr>
              <td colSpan={5} className="p-2 text-muted-foreground">
                Aucun match.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function AdminMatching() {
  return (
    <Tabs defaultValue="funnel" className="space-y-3">
      <TabsList>
        <TabsTrigger value="funnel">Par événement</TabsTrigger>
        <TabsTrigger value="matches">Matches membres</TabsTrigger>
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
