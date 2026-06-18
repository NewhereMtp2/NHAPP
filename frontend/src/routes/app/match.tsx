import { Link, useParams } from "react-router";

import { MatchPanel } from "@/components/matching/match-panel";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

// Per-occurrence matching page (ADR-024/050) — the deep-link target of the post-event "you can
// match" email. Lists the other present, opt-in attendees and lets the member declare typed
// matches; a reciprocal intent becomes a connection (see /app/connections).
export default function MatchRoute() {
  const { occurrenceId = "" } = useParams();

  return (
    <section className="space-y-3">
      <h2 className="font-serif text-2xl">Rencontres</h2>
      <p className="text-sm text-muted-foreground">
        Les autres participant·es présent·es et ouvert·es aux rencontres. Choisis le type de lien
        que tu souhaites — si c'est réciproque, vous serez connecté·es.
      </p>
      <Card className="p-3">
        <MatchPanel occurrenceId={occurrenceId} defaultOpen />
      </Card>
      <Button asChild size="sm" variant="ghost">
        <Link to="/app/connections">Voir mes connexions</Link>
      </Button>
    </section>
  );
}
