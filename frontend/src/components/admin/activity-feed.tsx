import { Activity } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useTranslation, type TranslationKey } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import { type ActivityItem, useAdminActivity } from "@/lib/queries";
import { useFormat } from "@/lib/use-format";
import { useVocabulary } from "@/lib/use-vocabulary";

// Coarse admin activity feed (ADR-068): grouped filter chips → CSV of activity types.
const FILTERS: { labelKey: TranslationKey; types: string }[] = [
  { labelKey: "admin.activity.filter.all", types: "" },
  {
    labelKey: "admin.activity.filter.subscriptions",
    types: "subscription_started",
  },
  {
    labelKey: "admin.activity.filter.registrations",
    types: "free_registration,paid_order",
  },
  { labelKey: "admin.activity.filter.events", types: "event_approved" },
  {
    labelKey: "admin.activity.filter.offers",
    types: "offer_created,offer_redeemed",
  },
  { labelKey: "admin.activity.filter.partners", types: "partner_onboarded" },
  {
    labelKey: "admin.activity.filter.matches",
    types: "match_intent_declared,match_formed",
  },
  {
    labelKey: "admin.activity.filter.import",
    types: "scrape_started,scrape_finished",
  },
  {
    labelKey: "admin.activity.filter.moderation",
    types: "user_reported,account_deleted,admin_action",
  },
];

export function ActivityFeed() {
  const { t } = useTranslation();
  const [filter, setFilter] = useState("");
  const activity = useAdminActivity(filter);

  return (
    <section className="space-y-3" data-testid="admin-activity">
      <h1 className="font-serif text-3xl">{t("admin.activity.title")}</h1>
      <p className="text-sm text-muted-foreground">
        {t("admin.activity.detail")}
      </p>

      <div className="flex flex-wrap gap-1">
        {FILTERS.map((chip) => (
          <Button
            key={chip.labelKey}
            size="sm"
            variant={filter === chip.types ? "secondary" : "ghost"}
            onClick={() => setFilter(chip.types)}
          >
            {t(chip.labelKey)}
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
          title={t("admin.activity.empty")}
          description={t("admin.activity.emptyHint")}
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
  const f = useFormat();
  const vocab = useVocabulary();
  return (
    <Card className="flex items-start justify-between gap-3 p-3 text-sm shadow-sm">
      <div className="space-y-0.5">
        <Badge
          variant="secondary"
          className="font-mono text-[11px] font-normal"
        >
          {vocab.label("activityType", item.type)}
        </Badge>
        <div className="text-foreground">{item.summary}</div>
      </div>
      <time className="shrink-0 font-mono text-xs text-muted-foreground">
        {f.dateTime(item.at)}
      </time>
    </Card>
  );
}
