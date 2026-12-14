import { CalendarDays } from "lucide-react";

import { type TranslationKey, useTranslation } from "@/i18n";
import type { WizardSettings } from "@/lib/queries";
import { useFormat } from "@/lib/use-format";

import { KINDS, type WizardState, parsePrice } from "./wizard-state";

// Live preview (spec principle 6): the card as a newcomer will see it, updated on every
// keystroke — title, photo, description in the active tab's language, practical facts, price.

export function WizardPreview({
  s,
  settings,
}: {
  s: WizardState;
  settings: WizardSettings;
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const kind = KINDS.find((k) => k.id === s.type);
  const Icon = kind?.icon ?? CalendarDays;
  const day = (iso: string) => (iso ? f.date(`${iso}T12:00:00`) : "");

  const meta: string[] = [];
  if ((s.type === "event" || s.type === "course") && s.date)
    meta.push(`${day(s.date)}${s.time ? ` · ${s.time}` : ""}`);
  if (s.type === "course" && s.sessions)
    meta.push(t("wizard.preview.sessions", { n: s.sessions }));
  if (s.type === "course")
    meta.push(t(`wizard.level.${s.level}` as TranslationKey));
  if (s.type === "service")
    meta.push(
      t(`wizard.mode.${s.service_mode}` as TranslationKey),
      s.duration ? `${s.duration} min` : "",
    );
  if (s.type === "product")
    meta.push(
      s.variants
        .map((v) => v.name)
        .filter(Boolean)
        .join(" · "),
      t(`wizard.delivery.${s.delivery}` as TranslationKey),
    );
  if (s.type === "deal" && s.valid_until)
    meta.push(t("wizard.preview.until", { date: day(s.valid_until) }));
  if ((s.type === "event" || s.type === "course") && s.seats)
    meta.push(t("wizard.preview.seats", { n: s.seats }));
  if (
    (s.type === "event" || s.type === "deal" || s.type === "course") &&
    s.place
  )
    meta.push(s.place.split(",")[0]);

  const price = parsePrice(s.price);
  const max = parsePrice(s.price_max);
  const priceLabel =
    s.type === "deal"
      ? s.discount || t("wizard.preview.memberBenefit")
      : s.payment === "free"
        ? t("wizard.pay.free")
        : !(price > 0)
          ? t("wizard.preview.price")
          : (max > price
              ? t("wizard.preview.range", {
                  min: f.price(Math.round(price * 100)),
                  max: f.price(Math.round(max * 100)),
                })
              : f.price(Math.round(price * 100))) +
            (s.payment === "onsite" ? ` ${t("wizard.preview.onsite")}` : "");

  return (
    <aside className="space-y-4 lg:sticky lg:top-4">
      <h3 className="text-sm font-semibold text-muted-foreground">
        {t("wizard.preview.heading")}
      </h3>
      <div className="mx-auto max-w-sm rounded-[2rem] bg-foreground p-3 shadow-xl">
        <div className="overflow-hidden rounded-3xl bg-background text-foreground">
          <div className="flex justify-between bg-card px-4 py-2 text-xs font-semibold">
            <span>New Here</span>
            <span>{s.lang.toUpperCase()}</span>
          </div>
          <div className="relative grid h-44 place-items-center bg-gradient-to-br from-brand/70 to-primary">
            {s.photo_url ? (
              <img
                src={s.photo_url}
                alt=""
                className="size-full object-cover"
              />
            ) : (
              <Icon
                className="size-16 text-primary-foreground/90"
                aria-hidden
              />
            )}
            {kind && (
              <span className="absolute left-3 top-3 rounded-full bg-card px-2.5 py-1 text-xs font-semibold text-primary">
                {t(kind.label)}
              </span>
            )}
          </div>
          <div className="space-y-3 p-4">
            <div>
              <h4 className="font-serif text-lg leading-tight">
                {s.title ||
                  (kind
                    ? t("wizard.preview.title")
                    : t("wizard.preview.pickType"))}
              </h4>
              <p className="text-xs text-muted-foreground">
                {settings.partner_name}
              </p>
            </div>
            {meta.filter(Boolean).length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {meta.filter(Boolean).map((m) => (
                  <span
                    key={m}
                    className="rounded-md bg-secondary px-2 py-0.5 text-xs"
                  >
                    {m}
                  </span>
                ))}
              </div>
            )}
            <p className="line-clamp-4 text-sm text-foreground/80">
              {s.desc[s.lang] || s.desc.fr || t("wizard.preview.description")}
            </p>
            <div className="flex items-center justify-between gap-2">
              <b className="font-serif text-lg">{priceLabel}</b>
              <span className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground">
                {kind ? t(kind.cta) : "—"}
              </span>
            </div>
          </div>
        </div>
      </div>

      <details className="rounded-xl bg-card p-4 text-sm shadow-sm">
        <summary className="cursor-pointer font-semibold">
          {t("wizard.profile.heading")}
        </summary>
        <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5">
          <dt className="text-muted-foreground">
            {t("wizard.profile.address")}
          </dt>
          <dd>{settings.default_address || "—"}</dd>
          <dt className="text-muted-foreground">
            {t("wizard.profile.languages")}
          </dt>
          <dd>
            {settings.languages
              .map((l) =>
                ["fr", "en", "es"].includes(l)
                  ? t(`lang.${l}` as TranslationKey)
                  : l,
              )
              .join(", ") || "—"}
          </dd>
          <dt className="text-muted-foreground">{t("wizard.profile.vat")}</dt>
          <dd>
            {settings.vat_regime
              ? t(`wizard.regime.${settings.vat_regime}` as TranslationKey)
              : "—"}
          </dd>
          <dt className="text-muted-foreground">
            {t("wizard.profile.contact")}
          </dt>
          <dd>{settings.contact_email || "—"}</dd>
        </dl>
      </details>
    </aside>
  );
}
