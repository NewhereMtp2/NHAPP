import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTranslation } from "@/i18n";
import { LANGUAGES } from "@/lib/constants";
import { errorMessage } from "@/lib/errors";
import {
  type MatchingForm,
  useMatchingProfile,
  useSetMatchable,
} from "@/lib/queries";

const CONTEXTS = ["friend", "pro", "both"] as const;

// B-5 « Activer le matching » (ADR-095): 3 fields — interests, languages, context — plus the
// explicit matching consent, distinct from the CGU and asked once. What is known is prefilled.
export function MatchingFormDialog({
  occurrenceId,
  participants,
  open,
  onOpenChange,
}: {
  occurrenceId: string;
  participants?: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const known = useMatchingProfile(open);
  const setMatchable = useSetMatchable();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("matchingB3.title")}</DialogTitle>
          <DialogDescription>
            {participants
              ? t("matchingB3.lead", { n: participants })
              : t("matchingB3.leadNoCount")}
          </DialogDescription>
        </DialogHeader>
        {known.data && (
          <FormBody
            key={occurrenceId}
            initial={known.data}
            pending={setMatchable.isPending}
            error={setMatchable.error ? errorMessage(setMatchable.error) : null}
            onSubmit={(form) =>
              setMatchable.mutate(
                { occurrenceId, optIn: true, form },
                { onSuccess: () => onOpenChange(false) },
              )
            }
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function FormBody({
  initial,
  pending,
  error,
  onSubmit,
}: {
  initial: {
    interests: string[];
    languages: string[];
    context: MatchingForm["context"] | null;
    consented: boolean;
  };
  pending: boolean;
  error: string | null;
  onSubmit: (form: MatchingForm) => void;
}) {
  const { t } = useTranslation();
  const [interests, setInterests] = useState(initial.interests.join(", "));
  const [languages, setLanguages] = useState<string[]>(initial.languages);
  const [context, setContext] = useState<MatchingForm["context"]>(
    initial.context ?? undefined,
  );
  const [consent, setConsent] = useState(initial.consented);

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          interests: interests
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          languages,
          context,
          consent,
        });
      }}
    >
      <div className="space-y-1">
        <Label htmlFor="b3-interests">{t("matchingB3.interests")}</Label>
        <Input
          id="b3-interests"
          value={interests}
          maxLength={300}
          placeholder={t("matchingB3.interestsPlaceholder")}
          onChange={(e) => setInterests(e.target.value)}
        />
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">
          {t("matchingB3.languages")}
        </legend>
        <div className="flex flex-wrap gap-3">
          {LANGUAGES.map((l) => (
            <Label
              key={l.value}
              className="flex items-center gap-2 text-sm font-normal"
            >
              <Checkbox
                checked={languages.includes(l.value)}
                onCheckedChange={(v) =>
                  setLanguages((cur) =>
                    v === true
                      ? [...cur, l.value]
                      : cur.filter((x) => x !== l.value),
                  )
                }
              />
              {t(l.labelKey)}
            </Label>
          ))}
        </div>
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">
          {t("matchingB3.context")}
        </legend>
        <div className="flex flex-wrap gap-2">
          {CONTEXTS.map((c) => (
            <Button
              key={c}
              type="button"
              size="sm"
              variant={context === c ? "default" : "outline"}
              aria-pressed={context === c}
              onClick={() => setContext(c)}
            >
              {t(`matchingB3.context.${c}`)}
            </Button>
          ))}
        </div>
      </fieldset>
      {!initial.consented && (
        <Label className="flex items-start gap-2 text-sm font-normal">
          <Checkbox
            checked={consent}
            onCheckedChange={(v) => setConsent(v === true)}
            className="mt-0.5"
          />
          {t("matchingB3.consent")}
        </Label>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
      <DialogFooter>
        <Button type="submit" disabled={pending || !consent}>
          {t("matchingB3.submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}
