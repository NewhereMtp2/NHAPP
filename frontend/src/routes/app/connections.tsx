import { Users } from "lucide-react";

import { ContactLinks } from "@/components/matching/contact-links";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { PersonLink } from "@/components/ui/person-link";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { UserAvatar } from "@/components/ui/user-avatar";
import { RELATIONSHIP_LABELS } from "@/lib/constants";
import { useMatches } from "@/lib/queries";

// "Mes connexions": reciprocal post-event matches with revealed contact details (ADR-024).
export default function ConnectionsRoute() {
  const matches = useMatches();
  const list = matches.data ?? [];

  return (
    <section className="space-y-4">
      <PageHeader
        eyebrow="Ta communauté"
        title="Mes"
        accent="connexions"
        subtitle="Les personnes rencontrées qui ont matché avec toi — et leurs coordonnées."
      />
      {list.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Users />
            </EmptyMedia>
            <EmptyTitle>Aucune connexion pour le moment</EmptyTitle>
            <EmptyDescription>
              Active « Visible pour les rencontres » sur un événement où tu
              étais présent·e — quand quelqu'un te répond, vous apparaissez ici
              avec ses coordonnées.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        list.map((m) => (
          <Card key={m.match_id} className="space-y-1.5 p-3 text-sm shadow-sm">
            <div className="flex items-center gap-2.5">
              <UserAvatar name={m.display_name} src={m.avatar_url} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <PersonLink
                    userId={m.user_id}
                    name={m.display_name}
                    className="font-serif text-lg leading-tight"
                  />
                  <Badge variant="secondary" className="font-sans font-normal">
                    {RELATIONSHIP_LABELS[m.my_type] ?? m.my_type}
                    {" / "}
                    {RELATIONSHIP_LABELS[m.their_type] ?? m.their_type}
                  </Badge>
                </div>
                <div className="text-muted-foreground">
                  {m.event_title} · {new Date(m.start_at).toLocaleDateString()}
                </div>
              </div>
            </div>
            <ContactLinks contact={m.contact} />
          </Card>
        ))
      )}
    </section>
  );
}
