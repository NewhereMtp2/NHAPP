import { useMemo, useState } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select-field";
import { useTranslation } from "@/i18n";
import { LANGUAGES, PRIORITY_NEEDS, SITUATIONS } from "@/lib/constants";
import type { OnboardingKey, Profile } from "@/lib/queries";
import { useDistricts } from "@/lib/queries";
import { useFormat } from "@/lib/use-format";
import { cn } from "@/lib/utils";

// One question of the arrival referential (ADR-091), shared by the A1 onboarding and « Mon
// profil ». Presentational: the parent owns the mutation. Multi-choice answers are kept in local
// state (the Suivant button enables as soon as there is an answer, Q5 caps at 3, a sector click
// selects all its districts) and handed up through `onChange`.

export type AnswerValue = string | string[] | null;

const MONTHS_BACK = 24;
const MONTHS_AHEAD = 12;
const UNKNOWN = "unknown";
const MAX_NEEDS = 3;

export function initialAnswer(
  key: OnboardingKey,
  profile: Profile | undefined,
): AnswerValue {
  if (!profile) return key === "arrival_month" ? null : [];
  switch (key) {
    case "arrival_month":
      return profile.arrival_month ? profile.arrival_month.slice(0, 7) : null;
    case "situation":
      return profile.situations ?? [];
    case "districts":
      return profile.districts ?? [];
    case "languages":
      return profile.spoken_languages ?? [];
    case "priority_needs":
      return profile.priority_needs ?? [];
  }
}

export function hasAnswer(value: AnswerValue): boolean {
  return Array.isArray(value) ? value.length > 0 : Boolean(value);
}

export function QuestionField({
  questionKey,
  value,
  onChange,
}: {
  questionKey: OnboardingKey;
  value: AnswerValue;
  onChange: (value: AnswerValue) => void;
}) {
  const list = Array.isArray(value) ? value : [];
  switch (questionKey) {
    case "arrival_month":
      return (
        <MonthField
          value={typeof value === "string" ? value : null}
          onChange={onChange}
        />
      );
    case "situation":
      return <Chips items={SITUATIONS} selected={list} onChange={onChange} />;
    case "priority_needs":
      return (
        <Chips
          items={PRIORITY_NEEDS}
          selected={list}
          onChange={onChange}
          max={MAX_NEEDS}
        />
      );
    case "languages":
      return <LanguagesField selected={list} onChange={onChange} />;
    case "districts":
      return <DistrictsField selected={list} onChange={onChange} />;
  }
}

function MonthField({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (v: AnswerValue) => void;
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const options = useMemo(() => {
    const now = new Date();
    const base = now.getFullYear() * 12 + now.getMonth();
    const out = [];
    for (let i = MONTHS_AHEAD; i >= -MONTHS_BACK; i--) {
      const idx = base + i;
      const year = Math.floor(idx / 12);
      const month = (idx % 12) + 1;
      out.push({
        value: `${year}-${String(month).padStart(2, "0")}`,
        label: f.monthYear(year, month),
      });
    }
    return out;
  }, [f]);
  return (
    <SelectField
      key={value ?? "empty"}
      name="arrival_month"
      ariaLabel={t("onboarding.arrival.label")}
      placeholder={t("onboarding.arrival.label")}
      options={options}
      defaultValue={value ?? undefined}
      onValueChange={(v) => onChange(v)}
    />
  );
}

function Chip({
  active,
  disabled,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "rounded-xl border px-4 py-3 text-left text-sm font-semibold transition-colors disabled:opacity-50",
        active
          ? "border-primary bg-accent text-accent-foreground"
          : "bg-card hover:bg-secondary",
      )}
    >
      {children}
    </button>
  );
}

function toggle(list: string[], v: string): string[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

function Chips({
  items,
  selected,
  onChange,
  max,
}: {
  items: {
    value: string;
    labelKey: Parameters<ReturnType<typeof useTranslation>["t"]>[0];
  }[];
  selected: string[];
  onChange: (v: AnswerValue) => void;
  max?: number;
}) {
  const { t } = useTranslation();
  const full = max !== undefined && selected.length >= max;
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">
        {t(max ? "onboarding.hint.needs" : "onboarding.hint.multiple")}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {items.map((i) => {
          const active = selected.includes(i.value);
          return (
            <Chip
              key={i.value}
              active={active}
              disabled={full && !active}
              onClick={() => onChange(toggle(selected, i.value))}
            >
              {t(i.labelKey)}
            </Chip>
          );
        })}
      </div>
    </div>
  );
}

function LanguagesField({
  selected,
  onChange,
}: {
  selected: string[];
  onChange: (v: AnswerValue) => void;
}) {
  const { t } = useTranslation();
  const known = LANGUAGES.map((l) => l.value);
  const others = selected.filter((v) => !known.includes(v));
  const [other, setOther] = useState(others.join(", "));

  function emit(base: string[], otherText: string) {
    const extra = otherText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    onChange([...base.filter((v) => known.includes(v)), ...extra]);
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {t("onboarding.hint.multiple")}
      </p>
      <div className="grid gap-2 sm:grid-cols-3">
        {LANGUAGES.map((l) => (
          <Chip
            key={l.value}
            active={selected.includes(l.value)}
            onClick={() => emit(toggle(selected, l.value), other)}
          >
            {t(l.labelKey)}
          </Chip>
        ))}
      </div>
      <div className="space-y-1">
        <Label htmlFor="onboarding-other-language">
          {t("onboarding.languages.other")}
        </Label>
        <Input
          id="onboarding-other-language"
          value={other}
          maxLength={120}
          placeholder={t("onboarding.languages.otherPlaceholder")}
          onChange={(e) => {
            setOther(e.target.value);
            emit(selected, e.target.value);
          }}
        />
      </div>
    </div>
  );
}

function DistrictsField({
  selected,
  onChange,
}: {
  selected: string[];
  onChange: (v: AnswerValue) => void;
}) {
  const { t } = useTranslation();
  const districts = useDistricts();
  const [query, setQuery] = useState("");
  const q = normalize(query);
  const unknown = selected.includes(UNKNOWN);

  function pick(next: string[]) {
    onChange(next.filter((v) => v !== UNKNOWN));
  }

  return (
    <div className="space-y-4">
      <Input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t("onboarding.districts.search")}
        aria-label={t("onboarding.districts.search")}
      />
      <Chip active={unknown} onClick={() => onChange(unknown ? [] : [UNKNOWN])}>
        {t("onboarding.districts.unknown")}
      </Chip>
      {(districts.data ?? []).map((sector) => {
        const shown = sector.districts.filter(
          (d) =>
            !q ||
            normalize(d).includes(q) ||
            normalize(sector.sector).includes(q),
        );
        if (shown.length === 0) return null;
        const all = sector.districts.every((d) => selected.includes(d));
        return (
          <section key={sector.sector} className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold">{sector.sector}</h3>
              <button
                type="button"
                className="text-xs font-semibold text-primary underline-offset-2 hover:underline"
                aria-pressed={all}
                onClick={() =>
                  pick(
                    all
                      ? selected.filter((d) => !sector.districts.includes(d))
                      : [...new Set([...selected, ...sector.districts])],
                  )
                }
              >
                {t("onboarding.districts.selectSector")}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {shown.map((d) => (
                <Chip
                  key={d}
                  active={selected.includes(d)}
                  onClick={() => pick(toggle(selected, d))}
                >
                  {d}
                </Chip>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}
