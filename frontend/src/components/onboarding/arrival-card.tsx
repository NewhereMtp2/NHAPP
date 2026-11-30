import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { type TranslationKey, useTranslation } from "@/i18n";
import { type OnboardingKey, type Profile, useOnboarding } from "@/lib/queries";
import { useFormat } from "@/lib/use-format";
import { useVocabulary } from "@/lib/use-vocabulary";

const KEYS: OnboardingKey[] = [
  "arrival_month",
  "situation",
  "districts",
  "languages",
  "priority_needs",
];

/** « Mon installation » (ADR-091): the 5 answers, each editable via /app/onboarding?q=<key>. */
export function ArrivalCard({ profile }: { profile: Profile }) {
  const { t } = useTranslation();
  const f = useFormat();
  const vocab = useVocabulary();
  const state = useOnboarding();
  const skipped = state.data?.questions.find(
    (q) => q.key === "districts",
  )?.skipped;

  function display(key: OnboardingKey): string {
    switch (key) {
      case "arrival_month": {
        if (!profile.arrival_month) return "";
        const [y, m] = profile.arrival_month.split("-").map(Number);
        const status = vocab.label("onboarding.status", profile.arrival_status);
        return `${f.monthYear(y, m)}${status ? ` · ${status}` : ""}`;
      }
      case "situation":
        return (profile.situations ?? [])
          .map((s) => vocab.label("onboarding.situation", s))
          .join(", ");
      case "districts":
        return (profile.districts ?? [])
          .map((d) => (d === "unknown" ? t("onboarding.districts.unknown") : d))
          .join(", ");
      case "languages":
        return (profile.spoken_languages ?? [])
          .map((l) => vocab.label("lang", l))
          .join(", ");
      case "priority_needs":
        return (profile.priority_needs ?? [])
          .map((n) => vocab.label("onboarding.need", n))
          .join(", ");
    }
  }

  return (
    <Card className="space-y-3 p-4 shadow-sm">
      <h2 className="font-serif text-2xl">{t("onboarding.profile.title")}</h2>
      <dl className="divide-y">
        {KEYS.map((key) => {
          const shown =
            display(key) ||
            (key === "districts" && skipped
              ? t("onboarding.profile.skipped")
              : t("onboarding.profile.notAnswered"));
          return (
            <div key={key} className="flex items-start gap-3 py-3">
              <div className="min-w-0 flex-1">
                <dt className="text-sm font-semibold">
                  {t(`onboarding.q.${key}` as TranslationKey)}
                </dt>
                <dd className="text-sm text-muted-foreground">{shown}</dd>
              </div>
              <Button asChild size="sm" variant="ghost">
                <Link to={`/app/onboarding?q=${key}`}>
                  {t("onboarding.profile.edit")}
                </Link>
              </Button>
            </div>
          );
        })}
      </dl>
    </Card>
  );
}

/** A1-11 banner: shown on the home feed until the referential is complete (ADR-091). */
export function OnboardingBanner() {
  const { t } = useTranslation();
  const state = useOnboarding();
  if (!state.data || state.data.completed) return null;
  return (
    <Card className="flex flex-wrap items-center gap-3 border-primary bg-accent p-4 text-accent-foreground">
      <p className="min-w-0 flex-1 text-sm font-semibold">
        {t("onboarding.banner", { n: state.data.remaining })}
      </p>
      <Button asChild size="sm">
        <Link to="/app/onboarding">{t("onboarding.banner.cta")}</Link>
      </Button>
    </Card>
  );
}
