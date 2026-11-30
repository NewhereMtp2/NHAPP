import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { type TranslationKey, useTranslation } from "@/i18n";
import { ARRIVAL_SITUATIONS } from "@/lib/constants";

/** The beta intake answers (ADR-090). Free-form on the API side; this is the form's shape. */
export type BetaAnswers = {
  origin: string;
  nationality: string;
  moves: string;
  reasons: string[];
  arrival_situation: string;
  since: string;
  household: string;
  occupation: string;
  age_range: string;
  french_level: string;
  passions: string[];
  passions_other: string;
  needs: string[];
  expectations: string;
  heard_from: string;
};

const MOVES = ["first", "some", "many"] as const;
const REASONS = [
  "work",
  "studies",
  "family",
  "lifestyle",
  "retirement",
  "other",
] as const;
const HOUSEHOLDS = ["alone", "couple", "family", "friends"] as const;
const OCCUPATIONS = [
  "employee",
  "freelance",
  "student",
  "seeking",
  "retired",
  "other",
] as const;
const AGES = ["18-24", "25-34", "35-44", "45-54", "55-64", "65+"] as const;
const FRENCH = ["none", "basic", "fluent"] as const;
// Passions reuse the controlled taxonomy slugs (ADR-019), so they can seed the profile's
// preferred categories — and therefore recommendations — right after sign-up.
export const PASSION_SLUGS = [
  "concert",
  "networking",
  "sport",
  "outdoor",
  "food",
  "art",
  "tech",
  "family",
  "nightlife",
] as const;
const NEEDS = [
  "friends",
  "network",
  "events",
  "admin",
  "deals",
  "housing",
  "language",
] as const;

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="space-y-4 rounded-xl border bg-card p-4">
      <legend className="px-1 text-sm font-bold uppercase tracking-wide text-brand-ink">
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

function Choices({
  name,
  legend,
  options,
  multiple = false,
  required = false,
  defaultValue,
}: {
  name: string;
  legend: string;
  options: { value: string; label: string }[];
  multiple?: boolean;
  required?: boolean;
  defaultValue?: string | string[];
}) {
  const isDefault = (v: string) =>
    Array.isArray(defaultValue) ? defaultValue.includes(v) : defaultValue === v;
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className="flex cursor-pointer items-center gap-2 rounded-full border bg-background px-3 py-1.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-accent has-[:checked]:text-accent-foreground"
          >
            <input
              type={multiple ? "checkbox" : "radio"}
              name={name}
              value={o.value}
              required={required && !multiple}
              defaultChecked={isDefault(o.value)}
              className="accent-primary"
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Text({
  name,
  label,
  optional,
  defaultValue,
}: {
  name: string;
  label: string;
  optional?: string;
  defaultValue?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={`bq-${name}`}>
        {label}
        {optional && (
          <span className="ml-1 font-normal text-muted-foreground">
            ({optional})
          </span>
        )}
      </Label>
      <Input id={`bq-${name}`} name={name} defaultValue={defaultValue} />
    </div>
  );
}

/**
 * The beta-only intake questionnaire shown before account creation (ADR-090): migration journey,
 * personal situation, passions, and expectations of a newcomer app. Presentational + uncontrolled
 * (FormData on submit); the parent owns what happens with the answers.
 */
export function BetaQuestionnaire({
  defaultValues,
  onSubmit,
}: {
  defaultValues?: Partial<BetaAnswers>;
  onSubmit: (answers: BetaAnswers) => void;
}) {
  const { t } = useTranslation();
  const opts = (prefix: string, values: readonly string[]) =>
    values.map((v) => ({
      value: v,
      label: t(`${prefix}.${v}` as TranslationKey),
    }));
  const d = defaultValues ?? {};
  const optional = t("beta.q.optional");

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const one = (k: string) => String(f.get(k) ?? "").trim();
        const many = (k: string) => f.getAll(k).map(String);
        onSubmit({
          origin: one("origin"),
          nationality: one("nationality"),
          moves: one("moves"),
          reasons: many("reasons"),
          arrival_situation: one("arrival_situation"),
          since: one("since"),
          household: one("household"),
          occupation: one("occupation"),
          age_range: one("age_range"),
          french_level: one("french_level"),
          passions: many("passions"),
          passions_other: one("passions_other"),
          needs: many("needs"),
          expectations: one("expectations"),
          heard_from: one("heard_from"),
        });
      }}
    >
      <Section title={t("beta.q.section.journey")}>
        <Text
          name="origin"
          label={t("beta.q.origin")}
          defaultValue={d.origin}
        />
        <Text
          name="nationality"
          label={t("beta.q.nationality")}
          optional={optional}
          defaultValue={d.nationality}
        />
        <Choices
          name="moves"
          legend={t("beta.q.moves")}
          options={opts("beta.q.moves", MOVES)}
          defaultValue={d.moves}
        />
        <Choices
          name="reasons"
          legend={t("beta.q.reason")}
          options={opts("beta.q.reason", REASONS)}
          multiple
          defaultValue={d.reasons}
        />
      </Section>

      <Section title={t("beta.q.section.situation")}>
        <Choices
          name="arrival_situation"
          legend={t("beta.q.arrival")}
          options={ARRIVAL_SITUATIONS.map((s) => ({
            value: s.value,
            label: t(s.labelKey),
          }))}
          required
          defaultValue={d.arrival_situation}
        />
        <Text
          name="since"
          label={t("beta.q.since")}
          optional={optional}
          defaultValue={d.since}
        />
        <Choices
          name="household"
          legend={t("beta.q.household")}
          options={opts("beta.q.household", HOUSEHOLDS)}
          defaultValue={d.household}
        />
        <Choices
          name="occupation"
          legend={t("beta.q.occupation")}
          options={opts("beta.q.occupation", OCCUPATIONS)}
          defaultValue={d.occupation}
        />
        <Choices
          name="age_range"
          legend={t("beta.q.age")}
          options={AGES.map((a) => ({ value: a, label: a }))}
          defaultValue={d.age_range}
        />
        <Choices
          name="french_level"
          legend={t("beta.q.frenchLevel")}
          options={opts("beta.q.frenchLevel", FRENCH)}
          defaultValue={d.french_level}
        />
      </Section>

      <Section title={t("beta.q.section.passions")}>
        <Choices
          name="passions"
          legend={t("beta.q.passions")}
          options={opts("category", PASSION_SLUGS)}
          multiple
          defaultValue={d.passions}
        />
        <Text
          name="passions_other"
          label={t("beta.q.passions.other")}
          optional={optional}
          defaultValue={d.passions_other}
        />
      </Section>

      <Section title={t("beta.q.section.expectations")}>
        <Choices
          name="needs"
          legend={t("beta.q.needs")}
          options={opts("beta.q.needs", NEEDS)}
          multiple
          defaultValue={d.needs}
        />
        <div className="space-y-1.5">
          <Label htmlFor="bq-expectations">{t("beta.q.expectations")}</Label>
          <Textarea
            id="bq-expectations"
            name="expectations"
            rows={3}
            defaultValue={d.expectations}
          />
        </div>
        <Text
          name="heard_from"
          label={t("beta.q.heardFrom")}
          optional={optional}
          defaultValue={d.heard_from}
        />
      </Section>

      <Button type="submit" size="lg" className="w-full rounded-full">
        {t("beta.signup.next")}
      </Button>
    </form>
  );
}
