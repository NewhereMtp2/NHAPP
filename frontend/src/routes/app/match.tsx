import { Link, useParams } from "react-router";

import { MatchPanel } from "@/components/matching/match-panel";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useTranslation } from "@/i18n";
import { useMyRegistrations } from "@/lib/queries";
import { useFormat } from "@/lib/use-format";

// Per-occurrence matching page (ADR-024/050) — the deep-link target of the post-event "you can
// match" email. Lists the other present, opt-in attendees and lets the member declare typed
// matches; a reciprocal intent becomes a connection (see /app/connections).
export default function MatchRoute() {
  const { t } = useTranslation();
  const f = useFormat();
  const { occurrenceId = "" } = useParams();
  // Contextualise the page with the linked event (the post-event email lands here cold).
  const regs = useMyRegistrations();
  const ctx = (regs.data ?? []).find((r) => r.occurrence_id === occurrenceId);

  return (
    <section className="space-y-3">
      <div>
        <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground">
          {t("nav.app.connections")}
        </p>
        <h2 className="font-serif text-2xl leading-tight">
          {ctx ? ctx.event_title : t("nav.app.connections")}
        </h2>
        {ctx && (
          <p className="text-sm text-muted-foreground">
            {f.dateTimeLong(ctx.start_at)}
          </p>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        {t("match.panel.hint")}
      </p>
      <Card className="p-3">
        <MatchPanel occurrenceId={occurrenceId} defaultOpen />
      </Card>
      <Button asChild size="sm" variant="ghost">
        <Link to="/app/connections">{t("match.seeConnections")}</Link>
      </Button>
    </section>
  );
}
