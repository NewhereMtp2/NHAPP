import { Users } from "lucide-react";

import { ContactLinks } from "@/components/matching/contact-links";
import { MemberModerationActions } from "@/components/matching/member-moderation-actions";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { PageHeader } from "@/components/ui/page-header";
import { PersonLink } from "@/components/ui/person-link";
import { UserAvatar } from "@/components/ui/user-avatar";
import { useTranslation } from "@/i18n";
import { useMatches } from "@/lib/queries";
import { useFormat } from "@/lib/use-format";
import { useVocabulary } from "@/lib/use-vocabulary";

// "Mes rencontres": reciprocal post-event matches with revealed contact details (ADR-024).
export default function ConnectionsRoute() {
  const { t } = useTranslation();
  const f = useFormat();
  const vocab = useVocabulary();
  const matches = useMatches();
  const list = matches.data ?? [];

  return (
    <section className="space-y-4">
      <PageHeader
        eyebrow={t("connections.eyebrow")}
        title={t("connections.title")}
        accent={t("connections.accent")}
        subtitle={t("connections.subtitle")}
      />
      {list.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Users />
            </EmptyMedia>
            <EmptyTitle>{t("connections.empty.title")}</EmptyTitle>
            <EmptyDescription>{t("connections.empty.detail")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        list.map((m) => (
          <Card key={m.match_id} className="space-y-1.5 p-3 text-sm shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <UserAvatar name={m.display_name} src={m.avatar_url} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <PersonLink
                      userId={m.user_id}
                      name={m.display_name}
                      className="font-serif text-lg leading-tight"
                    />
                    <Badge
                      variant="secondary"
                      className="font-sans font-normal"
                    >
                      {vocab.label("relationship", m.display_type)}
                    </Badge>
                  </div>
                  <div className="text-muted-foreground">
                    {m.event_title} · {f.date(m.start_at)}
                  </div>
                </div>
              </div>
              {/* An anonymous attendee has no account to block (ADR-024). */}
              {m.user_id && (
                <MemberModerationActions
                  userId={m.user_id}
                  name={m.display_name}
                />
              )}
            </div>
            <ContactLinks contact={m.contact} />
          </Card>
        ))
      )}
    </section>
  );
}
