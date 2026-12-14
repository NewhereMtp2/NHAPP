import { useMemo, useState } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select-field";
import { useTranslation } from "@/i18n";
import { LANGUAGES, PRIORITY_NEEDS, SITUATIONS } from "@/lib/constants";
import type { OnboardingKey, Profile } from "@/lib/queries";
import { useDistricts } from "@/lib/queries";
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

export const OTHER = "other";

/** Q2 / Q5 « Autre » comes with a free-text precision (ADR-101). */
export function initialOtherText(
  key: OnboardingKey,
  profile: Profile | undefined,
): string {
  if (key === "situation") return profile?.situation_other ?? "";
  if (key === "priority_needs") return profile?.priority_needs_other ?? "";
  return "";
}

export function hasAnswer(value: AnswerValue, otherText = ""): boolean {
  if (Array.isArray(value)) {
    if (value.length === 0) return false;
    return !value.includes(OTHER) || otherText.trim().length > 0;
  }
  return Boolean(value);
}

export function QuestionField({
  questionKey,
  value,
  onChange,
  otherText = "",
  onOtherText,
}: {
  questionKey: OnboardingKey;
  value: AnswerValue;
  onChange: (value: AnswerValue) => void;
  otherText?: string;
  onOtherText?: (text: string) => void;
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
      return (
        <Chips
          items={SITUATIONS}
          selected={list}
          onChange={onChange}
          otherText={otherText}
          onOtherText={onOtherText}
        />
      );
    case "priority_needs":
      return (
        <Chips
          items={PRIORITY_NEEDS}
          selected={list}
          onChange={onChange}
          max={MAX_NEEDS}
          otherText={otherText}
          onOtherText={onOtherText}
        />
      );
    case "languages":
      return <LanguagesField selected={list} onChange={onChange} />;
    case "districts":
      return <DistrictsField selected={list} onChange={onChange} />;
  }
}

// Q1 (ADR-101): month and year picked separately — one long list of 37 « mois année » was slow
// to scan. The answer is emitted only once both are set and inside the 24-back / 12-ahead window.
function MonthField({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (v: AnswerValue) => void;
}) {
  const { t, locale } = useTranslation();
  const [year, setYear] = useState(value ? value.slice(0, 4) : "");
  const [month, setMonth] = useState(value ? value.slice(5, 7) : "");
  const { years, months, inWindow } = useMemo(() => {
    const now = new Date();
    const base = now.getFullYear() * 12 + now.getMonth();
    const lo = base - MONTHS_BACK;
    const hi = base + MONTHS_AHEAD;
    const fmt = new Intl.DateTimeFormat(locale, {
      month: "long",
      timeZone: "UTC",
    });
    const ys = [];
    for (let y = Math.floor(hi / 12); y >= Math.floor(lo / 12); y--)
      ys.push({ value: String(y), label: String(y) });
    const ms = Array.from({ length: 12 }, (_, i) => {
      const label = fmt.format(new Date(Date.UTC(2000, i, 1)));
      return {
        value: String(i + 1).padStart(2, "0"),
        label: label.charAt(0).toUpperCase() + label.slice(1),
      };
    });
    return {
      years: ys,
      months: ms,
      inWindow: (y: string, m: string) => {
        const idx = Number(y) * 12 + Number(m) - 1;
        return idx >= lo && idx <= hi;
      },
    };
  }, [locale]);

  function emit(y: string, m: string) {
    setYear(y);
    setMonth(m);
    onChange(y && m && inWindow(y, m) ? `${y}-${m}` : null);
  }

  return (
    <div className="grid grid-cols-2 gap-2">
      <SelectField
        className="w-full"
        name="arrival_month_month"
        ariaLabel={t("onboarding.arrival.month")}
        placeholder={t("onboarding.arrival.month")}
        options={months.map((m) => ({
          ...m,
          disabled: year ? !inWindow(year, m.value) : false,
        }))}
        defaultValue={month || undefined}
        onValueChange={(m) => emit(year, m)}
      />
      <SelectField
        className="w-full"
        name="arrival_month_year"
        ariaLabel={t("onboarding.arrival.year")}
        placeholder={t("onboarding.arrival.year")}
        options={years}
        defaultValue={year || undefined}
        onValueChange={(y) => emit(y, month)}
      />
    </div>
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

function Labelled({
  emoji,
  children,
}: {
  emoji?: string;
  children: React.ReactNode;
}) {
  return (
    <>
      {emoji && (
        <span aria-hidden className="mr-2">
          {emoji}
        </span>
      )}
      {children}
    </>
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
  otherText = "",
  onOtherText,
}: {
  items: {
    value: string;
    labelKey: Parameters<ReturnType<typeof useTranslation>["t"]>[0];
    emoji?: string;
  }[];
  selected: string[];
  onChange: (v: AnswerValue) => void;
  max?: number;
  otherText?: string;
  onOtherText?: (text: string) => void;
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
              <Labelled emoji={i.emoji}>{t(i.labelKey)}</Labelled>
            </Chip>
          );
        })}
      </div>
      {onOtherText && selected.includes(OTHER) && (
        <div className="space-y-1">
          <Label htmlFor="onboarding-other-text">
            {t("onboarding.other.label")}
          </Label>
          <Input
            id="onboarding-other-text"
            value={otherText}
            maxLength={200}
            autoFocus
            placeholder={t("onboarding.other.placeholder")}
            onChange={(e) => onOtherText(e.target.value)}
          />
        </div>
      )}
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
            <Labelled emoji={l.emoji}>{t(l.labelKey)}</Labelled>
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
