import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RELATIONSHIP_LABELS } from "@/lib/constants";
import { errorMessage } from "@/lib/errors";
import { useMatchingOccurrences, useMemberMatches } from "@/lib/queries";

function OccurrenceFunnel() {
  const { data, error, isLoading } = useMatchingOccurrences();
  if (error)
    return <p className="text-sm text-destructive">{errorMessage(error)}</p>;
  if (isLoading) return <p className="text-sm text-muted-foreground">Chargement…</p>;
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
          </tr>
        </thead>
        <tbody>
          {(data ?? []).map((r) => (
            <tr key={r.occurrence_id} className="border-t">
              <td className="p-2 font-medium">{r.event_title}</td>
              <td className="p-2">{r.participants}</td>
              <td className="p-2">{r.matchable}</td>
              <td className="p-2">{r.intents}</td>
              <td className="p-2">{r.matches}</td>
              <td className="p-2">{Math.round(r.conversion * 100)}%</td>
            </tr>
          ))}
          {(data ?? []).length === 0 && (
            <tr>
              <td colSpan={6} className="p-2 text-muted-foreground">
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
            <th className="p-2">Types</th>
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
              <td className="p-2 text-muted-foreground">
                {RELATIONSHIP_LABELS[m.type_a] ?? m.type_a} /{" "}
                {RELATIONSHIP_LABELS[m.type_b] ?? m.type_b}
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
          Funnel par occurrence : participants → matchables → intentions → matches réciproques.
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
