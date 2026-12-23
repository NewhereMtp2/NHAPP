import { Loader2, X } from "lucide-react";
import { useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select-field";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/ui/user-avatar";
import { type TranslationKey, useTranslation } from "@/i18n";
import { useFormat } from "@/lib/use-format";
import type { Schemas } from "@/lib/api-schemas";
import { LANGUAGES } from "@/lib/constants";

const LEGAL_FORMS = [
  "association",
  "micro_entreprise",
  "societe",
  "collectivite",
  "particulier_connector",
] as const;
const VAT_REGIMES = ["assujetti", "franchise", "exonere"] as const;

export type PartnerProfileValues = {
  name: string;
  description: string;
  address: string;
  website_url: string;
  instagram: string;
  facebook: string;
  linkedin: string;
  tiktok: string;
  youtube: string;
  whatsapp: string;
  keywords: string[];
  terms: string;
  languages: string[];
  contact_email: string;
  contact_phone: string;
  legal_form: string;
  vat_regime: string;
  // Billing identity for NewHere's commission invoices (ADR-109).
  billing_name: string;
  billing_address_line1: string;
  billing_postal_code: string;
  billing_city: string;
  billing_country: string;
  siren: string;
  vat_number: string;
};

// Uncontrolled, presentational partner profile form. Shared by the partner's own "Profil
// partenaire" screen and the admin's edit dialog (a NewHere admin may fix a partner's page —
// logo, description… — without asking them to log in). The parent owns both mutations: the
// profile save and the logo upload.
export function PartnerProfileForm({
  profile,
  submitting,
  uploadingLogo = false,
  onLogoChange,
  onSubmit,
  submitLabel,
}: {
  profile: Schemas["PartnerProfile"];
  submitting: boolean;
  uploadingLogo?: boolean;
  onLogoChange?: (file: File) => void; // omit → no logo control
  onSubmit: (values: PartnerProfileValues) => void;
  submitLabel?: string;
}) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const fileRef = useRef<HTMLInputElement>(null);
  const p = profile;
  // Keywords are a chip list, so they can't ride on FormData like the rest of the form.
  const [keywords, setKeywords] = useState<string[]>(p.keywords ?? []);
  const [keywordDraft, setKeywordDraft] = useState("");

  function addKeyword() {
    const value = keywordDraft.trim();
    if (value && !keywords.includes(value))
      setKeywords((prev) => [...prev, value]);
    setKeywordDraft("");
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <UserAvatar name={p.name} src={p.logo_url} className="size-16" />
        {onLogoChange && (
          <div className="space-y-1">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onLogoChange(file);
                e.target.value = "";
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploadingLogo}
              onClick={() => fileRef.current?.click()}
            >
              {uploadingLogo && (
                <Loader2 className="mr-1.5 size-4 animate-spin" />
              )}
              {t("partner.profile.changeLogo")}
            </Button>
          </div>
        )}
      </div>

      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const d = new FormData(e.currentTarget);
          onSubmit({
            name: String(d.get("name") || ""),
            description: String(d.get("description") || ""),
            address: String(d.get("address") || ""),
            website_url: String(d.get("website_url") || ""),
            instagram: String(d.get("instagram") || ""),
            facebook: String(d.get("facebook") || ""),
            linkedin: String(d.get("linkedin") || ""),
            tiktok: String(d.get("tiktok") || ""),
            youtube: String(d.get("youtube") || ""),
            whatsapp: String(d.get("whatsapp") || ""),
            keywords,
            terms: String(d.get("terms") || ""),
            languages: d.getAll("languages").map(String),
            contact_email: String(d.get("contact_email") || ""),
            contact_phone: String(d.get("contact_phone") || ""),
            legal_form: String(d.get("legal_form") || ""),
            vat_regime: String(d.get("vat_regime") || ""),
            billing_name: String(d.get("billing_name") || ""),
            billing_address_line1: String(d.get("billing_address_line1") || ""),
            billing_postal_code: String(d.get("billing_postal_code") || ""),
            billing_city: String(d.get("billing_city") || ""),
            billing_country: String(d.get("billing_country") || ""),
            siren: String(d.get("siren") || ""),
            vat_number: String(d.get("vat_number") || ""),
          });
        }}
      >
        <Field label={t("field.name")} htmlFor="pp-name">
          <Input id="pp-name" name="name" defaultValue={p.name} />
        </Field>
        <Field
          label={t("partner.profile.activityDescription")}
          htmlFor="pp-desc"
        >
          <Textarea
            id="pp-desc"
            name="description"
            defaultValue={p.description ?? ""}
            placeholder={t("partner.profile.descriptionPlaceholder")}
          />
        </Field>
        <Field label={t("partner.profile.address")} htmlFor="pp-address">
          <Input
            id="pp-address"
            name="address"
            defaultValue={p.address ?? ""}
            placeholder="2 Place de la Comédie, Montpellier"
          />
        </Field>
        <Field label={t("partner.profile.website")} htmlFor="pp-web">
          <Input
            id="pp-web"
            name="website_url"
            defaultValue={p.website_url ?? ""}
            placeholder="https://…"
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Instagram" htmlFor="pp-ig">
            <Input
              id="pp-ig"
              name="instagram"
              defaultValue={p.instagram ?? ""}
              placeholder="@pseudo"
            />
          </Field>
          <Field label="Facebook" htmlFor="pp-fb">
            <Input
              id="pp-fb"
              name="facebook"
              defaultValue={p.facebook ?? ""}
              placeholder="facebook.com/…"
            />
          </Field>
          <Field label="LinkedIn" htmlFor="pp-li">
            <Input
              id="pp-li"
              name="linkedin"
              defaultValue={p.linkedin ?? ""}
              placeholder="linkedin.com/…"
            />
          </Field>
          <Field label="TikTok" htmlFor="pp-tt">
            <Input
              id="pp-tt"
              name="tiktok"
              defaultValue={p.tiktok ?? ""}
              placeholder="@pseudo"
            />
          </Field>
          <Field label="YouTube" htmlFor="pp-yt">
            <Input
              id="pp-yt"
              name="youtube"
              defaultValue={p.youtube ?? ""}
              placeholder="youtube.com/@…"
            />
          </Field>
          <Field label="WhatsApp" htmlFor="pp-wa">
            <Input
              id="pp-wa"
              name="whatsapp"
              defaultValue={p.whatsapp ?? ""}
              placeholder="+33 6 12 34 56 78"
            />
          </Field>
        </div>

        {/* Keywords: a discovery signal the partner writes themselves, deliberately separate
            from the controlled category taxonomy (ADR-019/085). */}
        <Field label={t("partner.profile.keywords")} htmlFor="pp-kw">
          <div className="flex gap-2">
            <Input
              id="pp-kw"
              value={keywordDraft}
              placeholder={t("partner.profile.keywordPlaceholder")}
              onChange={(e) => setKeywordDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addKeyword();
                }
              }}
            />
            <Button type="button" variant="outline" onClick={addKeyword}>
              {t("profile.interests.add")}
            </Button>
          </div>
          {keywords.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1.5">
              {keywords.map((kw) => (
                <Badge
                  key={kw}
                  variant="secondary"
                  className="gap-1 font-normal"
                >
                  {kw}
                  <button
                    type="button"
                    aria-label={t("profile.interests.remove", { tag: kw })}
                    onClick={() =>
                      setKeywords((prev) => prev.filter((k) => k !== kw))
                    }
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <X className="size-3" />
                  </button>
                </Badge>
              ))}
            </div>
          )}
          <p className="pt-1 text-xs text-muted-foreground">
            {t("partner.profile.keywordsHint")}
          </p>
        </Field>

        {/* The partner's own T&Cs, shown to a member before they pay (ADR-085). */}
        <Field label={t("partner.profile.terms")} htmlFor="pp-terms">
          <Textarea
            id="pp-terms"
            name="terms"
            rows={4}
            defaultValue={p.terms ?? ""}
            placeholder={t("partner.profile.termsPlaceholder")}
          />
          <p className="pt-1 text-xs text-muted-foreground">
            {t("partner.profile.termsHint")}
          </p>
        </Field>
        {/* Public contact — members had no way to reach an organizer with a question about an
            event (client feedback 2026-08-17, ADR-084). */}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("partner.profile.contactEmail")} htmlFor="pp-cmail">
            <Input
              id="pp-cmail"
              name="contact_email"
              type="email"
              defaultValue={p.contact_email ?? ""}
              placeholder="contact@exemple.fr"
            />
          </Field>
          <Field label={t("partner.profile.contactPhone")} htmlFor="pp-cphone">
            <Input
              id="pp-cphone"
              name="contact_phone"
              type="tel"
              defaultValue={p.contact_phone ?? ""}
              placeholder="+33 4 67 00 00 00"
            />
          </Field>
        </div>
        <p className="text-xs text-muted-foreground">
          {t("partner.profile.contactHint")}
        </p>
        <Field label={t("partner.profile.languages")} htmlFor="pp-langs">
          <div id="pp-langs" className="flex flex-wrap gap-4 pt-1">
            {LANGUAGES.map((l) => (
              <label
                key={l.value}
                className="flex items-center gap-2 text-sm font-normal"
              >
                <Checkbox
                  name="languages"
                  value={l.value}
                  defaultChecked={(p.languages ?? []).includes(l.value)}
                />
                {t(l.labelKey)}
              </label>
            ))}
          </div>
        </Field>
        {/* Entered once, reused by every offer (offer wizard, ADR-102). */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("wizard.legalForm")} htmlFor="pp-legal">
            <SelectField
              name="legal_form"
              ariaLabel={t("wizard.legalForm")}
              className="w-full"
              defaultValue={p.legal_form ?? undefined}
              options={LEGAL_FORMS.map((v) => ({
                value: v,
                label: t(`wizard.form.${v}` as TranslationKey),
              }))}
            />
          </Field>
          <Field label={t("wizard.vatRegime")} htmlFor="pp-vat">
            <SelectField
              name="vat_regime"
              ariaLabel={t("wizard.vatRegime")}
              className="w-full"
              defaultValue={p.vat_regime ?? undefined}
              options={VAT_REGIMES.map((v) => ({
                value: v,
                label: t(`wizard.regime.${v}` as TranslationKey),
              }))}
            />
          </Field>
        </div>
        {/* Commission invoices (ADR-109): the mandatory B2B mentions. */}
        <fieldset className="space-y-3 rounded-md border p-4">
          <legend className="px-1 text-sm font-semibold">
            {t("partner.billing.title")}
          </legend>
          <p className="text-xs text-muted-foreground">
            {t("partner.billing.hint")}
          </p>
          <Field label={t("partner.billing.name")} htmlFor="pp-bill-name">
            <Input
              id="pp-bill-name"
              name="billing_name"
              defaultValue={p.billing_name ?? ""}
            />
          </Field>
          <Field label={t("partner.billing.address")} htmlFor="pp-bill-line1">
            <Input
              id="pp-bill-line1"
              name="billing_address_line1"
              defaultValue={p.billing_address_line1 ?? ""}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t("partner.billing.postalCode")} htmlFor="pp-bill-pc">
              <Input
                id="pp-bill-pc"
                name="billing_postal_code"
                defaultValue={p.billing_postal_code ?? ""}
              />
            </Field>
            <Field label={t("partner.billing.city")} htmlFor="pp-bill-city">
              <Input
                id="pp-bill-city"
                name="billing_city"
                defaultValue={p.billing_city ?? ""}
              />
            </Field>
            <Field
              label={t("partner.billing.country")}
              htmlFor="pp-bill-country"
            >
              <Input
                id="pp-bill-country"
                name="billing_country"
                maxLength={2}
                defaultValue={p.billing_country ?? "FR"}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("partner.billing.siren")} htmlFor="pp-bill-siren">
              <Input
                id="pp-bill-siren"
                name="siren"
                inputMode="numeric"
                defaultValue={p.siren ?? ""}
              />
            </Field>
            <Field label={t("partner.billing.vatNumber")} htmlFor="pp-bill-vat">
              <Input
                id="pp-bill-vat"
                name="vat_number"
                defaultValue={p.vat_number ?? ""}
              />
            </Field>
          </div>
        </fieldset>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="sm" disabled={submitting}>
            {submitLabel ?? t("action.save")}
          </Button>
          {p.profile_updated_at && (
            <span className="text-xs text-muted-foreground" data-testid="profile-saved-at">
              {t("partner.profile.savedAt", {
                date: fmt.dateTime(p.profile_updated_at),
              })}
            </span>
          )}
        </div>
      </form>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}
