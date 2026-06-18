import { ContactLinks } from "@/components/matching/contact-links";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { RELATIONSHIP_LABELS } from "@/lib/constants";
import { useMatches } from "@/lib/queries";

// "Mes connexions": reciprocal post-event matches with revealed contact details (ADR-024).
export default function ConnectionsRoute() {
  const matches = useMatches();
  const list = matches.data ?? [];

  return (
    <section className="space-y-3">
      <h2 className="font-serif text-2xl">Mes connexions</h2>
      {list.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Aucune connexion pour le moment. Active « Visible pour les rencontres »
          sur un événement où tu étais présent·e.
        </p>
      )}
      {list.map((m) => (
        <Card key={m.match_id} className="space-y-1.5 p-3 text-sm shadow-sm">
          <div className="flex items-center gap-2">
            <span className="font-serif text-lg leading-tight">
              {m.display_name}
            </span>
            <Badge variant="secondary" className="font-sans font-normal">
              {RELATIONSHIP_LABELS[m.my_type] ?? m.my_type}
              {" / "}
              {RELATIONSHIP_LABELS[m.their_type] ?? m.their_type}
            </Badge>
          </div>
          <div className="text-muted-foreground">
            {m.event_title} · {new Date(m.start_at).toLocaleDateString()}
          </div>
          <ContactLinks contact={m.contact} />
        </Card>
      ))}
    </section>
  );
}
