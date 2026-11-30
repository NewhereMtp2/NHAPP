import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LOCALES, useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import { useEventTranslations, useSaveEventTranslation } from "@/lib/queries";
import { useVocabulary } from "@/lib/use-vocabulary";

// Per-language editor for an event's title & description (ADR-022). Content is auto-translated by
// the LLM; this lets an admin/partner correct an imperfect translation. Edits are stored as
// "human" overrides that survive later source edits and LLM re-runs.
export function EventTranslationsEditor({ eventId }: { eventId: string }) {
  const { t } = useTranslation();
  const vocab = useVocabulary();
  const translations = useEventTranslations(eventId);
  const data = translations.data;
  if (translations.isLoading || !data) {
    return (
      <p className="text-sm text-muted-foreground">{t("state.loading")}</p>
    );
  }

  const otherLocales = LOCALES.filter((l) => l !== data.source_locale);
  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-serif text-2xl">{t("translations.title")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("translations.detail", {
            language: vocab.label("lang", data.source_locale),
          })}
        </p>
      </div>
      {otherLocales.map((locale) => (
        <LocaleEditor
          key={locale}
          eventId={eventId}
          locale={locale}
          title={
            data.items.find((i) => i.locale === locale && i.field === "title")
              ?.text ?? ""
          }
          description={
            data.items.find(
              (i) => i.locale === locale && i.field === "description",
            )?.text ?? ""
          }
          humanTitle={
            data.items.find((i) => i.locale === locale && i.field === "title")
              ?.source === "human"
          }
        />
      ))}
    </section>
  );
}

function LocaleEditor({
  eventId,
  locale,
  title,
  description,
  humanTitle,
}: {
  eventId: string;
  locale: string;
  title: string;
  description: string;
  humanTitle: boolean;
}) {
  const { t } = useTranslation();
  const vocab = useVocabulary();
  const save = useSaveEventTranslation(eventId);
  // Uncontrolled would not reflect the refreshed values after save, so keep local state keyed
  // to the fetched text (remounts when it changes via the parent's data).
  const [draftTitle, setDraftTitle] = useState(title);
  const [draftDescription, setDraftDescription] = useState(description);

  return (
    <Card className="space-y-2 p-3 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="font-medium">{vocab.label("lang", locale)}</span>
        {humanTitle && (
          <span className="text-xs text-muted-foreground">
            {t("translations.human")}
          </span>
        )}
      </div>
      <Label htmlFor={`tr-title-${locale}`}>{t("field.title")}</Label>
      <Input
        id={`tr-title-${locale}`}
        value={draftTitle}
        onChange={(e) => setDraftTitle(e.target.value)}
      />
      <Label htmlFor={`tr-desc-${locale}`}>{t("field.description")}</Label>
      <Textarea
        id={`tr-desc-${locale}`}
        value={draftDescription}
        onChange={(e) => setDraftDescription(e.target.value)}
      />
      <Button
        size="sm"
        disabled={save.isPending}
        onClick={() =>
          save.mutate(
            { locale, title: draftTitle, description: draftDescription },
            {
              onSuccess: () => toast.success(t("translations.saved")),
              onError: (e) => toast.error(errorMessage(e)),
            },
          )
        }
      >
        {t("action.save")}
      </Button>
    </Card>
  );
}
