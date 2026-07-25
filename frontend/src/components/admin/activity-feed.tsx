import { Activity } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/lib/errors";
import { type ActivityItem, useAdminActivity } from "@/lib/queries";

// Coarse admin activity feed (ADR-068): grouped filter chips → CSV of activity types.
const FILTERS: { label: string; types: string }[] = [
  { label: "Tout", types: "" },
  { label: "Abonnements", types: "subscription_started" },
  { label: "Inscriptions", types: "free_registration,paid_order" },
  { label: "Événements", types: "event_approved" },
  { label: "Services & Produits", types: "offer_created,offer_redeemed" },
  { label: "Partenaires", types: "partner_onboarded" },
  { label: "Matchs", types: "match_intent_declared,match_formed" },
  { label: "Scraping", types: "scrape_started,scrape_finished" },
  { label: "Modération", types: "user_reported,account_deleted,admin_action" },
];

// Short FR label per type for the row badge.
const TYPE_LABEL: Record<string, string> = {
  subscription_started: "Abonnement",
  free_registration: "Inscription",
  paid_order: "Achat",
  event_approved: "Event modéré",
  offer_created: "Service & Produit",
  offer_redeemed: "Service & Produit utilisé",
  partner_onboarded: "Partenaire",
  match_intent_declared: "Intention",
  match_formed: "Match",
  user_reported: "Signalement",
  account_deleted: "RGPD",
  scrape_started: "Scraping",
  scrape_finished: "Scraping",
  admin_action: "Action admin",
};

export function ActivityFeed() {
  const [filter, setFilter] = useState("");
  const activity = useAdminActivity(filter);

  return (
    <section className="space-y-3" data-testid="admin-activity">
      <h1 className="font-serif text-3xl">Activité</h1>
      <p className="text-sm text-muted-foreground">
        Les événements clés du système (grosses mailles). Le détail granulaire vit dans
        Mixpanel.
      </p>

      <div className="flex flex-wrap gap-1">
        {FILTERS.map((f) => (
          <Button
            key={f.label}
            size="sm"
            variant={filter === f.types ? "secondary" : "ghost"}
            onClick={() => setFilter(f.types)}
          >
            {f.label}
          </Button>
        ))}
      </div>

      {activity.error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(activity.error)}
        </p>
      )}

      {activity.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-lg" />
          ))}
        </div>
      ) : (activity.data ?? []).length === 0 ? (
        <EmptyState
          icon={Activity}
          title="Aucune activité"
          description="Les inscriptions, paiements, matchs et actions récents apparaîtront ici."
        />
      ) : (
        <ol className="space-y-2">
          {(activity.data ?? []).map((item, i) => (
            <ActivityRow key={`${item.type}-${item.at}-${i}`} item={item} />
          ))}
        </ol>
      )}
    </section>
  );
}

function ActivityRow({ item }: { item: ActivityItem }) {
  return (
    <Card className="flex items-start justify-between gap-3 p-3 text-sm shadow-sm">
      <div className="space-y-0.5">
        <Badge variant="secondary" className="font-mono text-[11px] font-normal">
          {TYPE_LABEL[item.type] ?? item.type}
        </Badge>
        <div className="text-foreground">{item.summary}</div>
      </div>
      <time className="shrink-0 font-mono text-xs text-muted-foreground">
        {new Date(item.at).toLocaleString()}
      </time>
    </Card>
  );
}
