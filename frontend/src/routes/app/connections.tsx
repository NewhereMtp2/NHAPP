import { ContactLinks } from "@/components/matching/contact-links";
import { RELATIONSHIP_LABELS } from "@/lib/constants";
import { useMatches } from "@/lib/queries";

// "Mes connexions": reciprocal post-event matches with revealed contact details (ADR-024).
export default function ConnectionsRoute() {
  const matches = useMatches();
  const list = matches.data ?? [];

  return (
    <section className="space-y-2">
      <h2 className="font-semibold">Mes connexions</h2>
      {list.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Aucune connexion pour le moment. Active « Visible pour les rencontres »
          sur un événement où tu étais présent·e.
        </p>
      )}
      {list.map((m) => (
        <div
          key={m.match_id}
          className="space-y-1 rounded-md border p-2 text-sm"
        >
          <div className="font-medium">{m.display_name}</div>
          <div className="text-muted-foreground">
            {m.event_title} · {new Date(m.start_at).toLocaleDateString()} ·{" "}
            {RELATIONSHIP_LABELS[m.my_type] ?? m.my_type}
            {" / "}
            {RELATIONSHIP_LABELS[m.their_type] ?? m.their_type}
          </div>
          <ContactLinks contact={m.contact} />
        </div>
      ))}
    </section>
  );
}
