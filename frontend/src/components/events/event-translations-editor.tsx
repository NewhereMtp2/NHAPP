import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LANGUAGE_LABELS } from "@/lib/constants";
import { errorMessage } from "@/lib/errors";
import { useEventTranslations, useSaveEventTranslation } from "@/lib/queries";

const TARGET_LOCALES = ["fr", "en", "es"];

// Per-language editor for an event's title & description (ADR-022). Content is auto-translated by
// the LLM; this lets an admin/partner correct an imperfect translation. Edits are stored as
// "human" overrides that survive later source edits and LLM re-runs.
export function EventTranslationsEditor({ eventId }: { eventId: string }) {
  const translations = useEventTranslations(eventId);
  const t = translations.data;
  if (translations.isLoading || !t) {
    return (
      <p className="text-sm text-muted-foreground">Chargement des traductions…</p>
    );
  }

  const otherLocales = TARGET_LOCALES.filter((l) => l !== t.source_locale);
  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-serif text-2xl">Traductions</h2>
        <p className="text-sm text-muted-foreground">
          Traduit automatiquement depuis le{" "}
          {LANGUAGE_LABELS[t.source_locale] ?? t.source_locale}. Corrige une
          traduction imparfaite : ta version remplace celle de la machine et
          n'est plus écrasée.
        </p>
      </div>
      {otherLocales.map((locale) => (
        <LocaleEditor
          key={locale}
          eventId={eventId}
          locale={locale}
          title={
            t.items.find((i) => i.locale === locale && i.field === "title")
              ?.text ?? ""
          }
          description={
            t.items.find(
              (i) => i.locale === locale && i.field === "description",
            )?.text ?? ""
          }
          humanTitle={
            t.items.find((i) => i.locale === locale && i.field === "title")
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
  const save = useSaveEventTranslation(eventId);
  // Uncontrolled would not reflect the refreshed values after save, so keep local state keyed
  // to the fetched text (remounts when it changes via the parent's data).
  const [t, setT] = useState(title);
  const [d, setD] = useState(description);

  return (
    <Card className="space-y-2 p-3 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="font-medium">
          {LANGUAGE_LABELS[locale] ?? locale}
        </span>
        {humanTitle && (
          <span className="text-xs text-muted-foreground">corrigé à la main</span>
        )}
      </div>
      <Label htmlFor={`tr-title-${locale}`}>Titre</Label>
      <Input
        id={`tr-title-${locale}`}
        value={t}
        onChange={(e) => setT(e.target.value)}
      />
      <Label htmlFor={`tr-desc-${locale}`}>Description</Label>
      <Textarea
        id={`tr-desc-${locale}`}
        value={d}
        onChange={(e) => setD(e.target.value)}
      />
      <Button
        size="sm"
        disabled={save.isPending}
        onClick={() =>
          save.mutate(
            { locale, title: t, description: d },
            {
              onSuccess: () => toast.success("Traduction enregistrée."),
              onError: (e) => toast.error(errorMessage(e)),
            },
          )
        }
      >
        Enregistrer
      </Button>
    </Card>
  );
}
