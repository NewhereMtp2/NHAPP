import { Loader2, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { DataPrivacySection } from "@/components/account/data-privacy";
import { PlansCard } from "@/components/account/plans-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SelectField } from "@/components/ui/select-field";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/ui/user-avatar";
import { LOCALES, type Locale, useTranslation } from "@/i18n";
import { ARRIVAL_SITUATIONS, CONTACT_CHANNELS } from "@/lib/constants";
import { errorMessage } from "@/lib/errors";
import {
  useCancelSubscription,
  useCategories,
  useProfile,
  useResumeSubscription,
  useSubscription,
  useUpdateProfile,
  useUploadAvatar,
} from "@/lib/queries";
import { useCategoryLabel } from "@/lib/use-category-label";
import { useFormat } from "@/lib/use-format";
import { useVocabulary } from "@/lib/use-vocabulary";

// Account screen: identity (avatar/name), interests (categories + free-text tags for matching),
// contact details (revealed to matches), subscription management, GDPR actions.
export default function ProfileRoute() {
  const { t } = useTranslation();
  const profile = useProfile();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("profile.eyebrow")}
        title={t("profile.title")}
        accent={t("profile.accent")}
        subtitle={t("profile.subtitle")}
      />
      {profile.data && <IdentityCard profile={profile.data} />}
      {profile.data && <SituationCard profile={profile.data} />}
      <LanguageCard />
      {profile.data && <InterestsCard profile={profile.data} />}
      {profile.data && <ContactCard profile={profile.data} />}
      <PlansCard />
      <SubscriptionCard />
      <DataPrivacySection />
    </div>
  );
}

// Where the member stands in their move (ADR-090) — pre-filled by the beta questionnaire.
function SituationCard({ profile }: { profile: Profile }) {
  const { t } = useTranslation();
  const update = useUpdateProfile();
  return (
    <Card className="space-y-3 p-4 shadow-sm">
      <h2 className="font-serif text-2xl">{t("beta.profile.situation")}</h2>
      <div role="radiogroup" aria-label={t("beta.profile.situation")} className="grid gap-2">
        {ARRIVAL_SITUATIONS.map((s) => {
          const active = profile.arrival_situation === s.value;
          return (
            <button
              key={s.value}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={update.isPending}
              onClick={() =>
                update.mutate(
                  { arrival_situation: s.value },
                  {
                    onSuccess: () => toast.success(t("profile.contact.saved")),
                    onError: (err) => toast.error(errorMessage(err)),
                  },
                )
              }
              className={
                "rounded-xl border px-4 py-3 text-left text-sm font-semibold transition-colors " +
                (active
                  ? "border-primary bg-accent text-accent-foreground"
                  : "bg-card hover:bg-secondary")
              }
            >
              {t(s.labelKey)}
            </button>
          );
        })}
      </div>
    </Card>
  );
}

function SubscriptionCard() {
  const { t } = useTranslation();
  const f = useFormat();
  const vocab = useVocabulary();
  const subscription = useSubscription();
  const cancelSubscription = useCancelSubscription();
  const resumeSubscription = useResumeSubscription();
  const busy = cancelSubscription.isPending || resumeSubscription.isPending;

  const sub = subscription.data;
  if (!sub || sub.status === "none") return null;
  const plan = vocab.label("plan", sub.plan);

  return (
    <Card className="space-y-2 p-4 shadow-sm">
      <h2 className="font-serif text-2xl">{t("subscription.title")}</h2>
      {sub.cancel_at_period_end ? (
        <>
          <p className="text-sm text-muted-foreground">
            {t("subscription.cancelled", { plan })}{" "}
            {sub.current_period_end
              ? t("subscription.accessUntil", {
                  date: f.date(sub.current_period_end),
                })
              : t("subscription.noRenewal")}
          </p>
          {/* Changing your mind must not mean subscribing again — that opened a second Stripe
              subscription and billed twice (ADR-081). */}
          <Button
            size="sm"
            disabled={busy}
            onClick={() =>
              resumeSubscription.mutate(undefined, {
                onSuccess: () => toast.success(t("subscription.resumed.toast")),
                onError: (e) => toast.error(errorMessage(e)),
              })
            }
          >
            {t("subscription.resume")}
          </Button>
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {t("subscription.active", { plan })}{" "}
            {sub.current_period_end
              ? t("subscription.renewsOn", { date: f.date(sub.current_period_end) })
              : ""}
          </p>
          <ConfirmDialog
            trigger={
              <Button variant="outline" size="sm" disabled={busy}>
                {t("subscription.cancel")}
              </Button>
            }
            title={t("subscription.confirmCancel.title")}
            description={t("subscription.confirmCancel.detail")}
            confirmLabel={t("subscription.cancel")}
            destructive
            onConfirm={() =>
              cancelSubscription.mutate(undefined, {
                onSuccess: () => toast.success(t("subscription.cancelled.toast")),
                onError: (e) => toast.error(errorMessage(e)),
              })
            }
          />
        </>
      )}
    </Card>
  );
}

// Preferred display language (user.md): drives the UI, content display and pushes (ADR-022).
function LanguageCard() {
  const { locale, setLocale, t } = useTranslation();
  const vocab = useVocabulary();
  const update = useUpdateProfile();
  return (
    <Card className="space-y-3 p-4 shadow-sm">
      <div>
        <h2 className="font-serif text-2xl">{t("profile.language.title")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("profile.language.detail")}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Label htmlFor="locale-select">{t("profile.language.field")}</Label>
        <Select
          value={locale}
          onValueChange={(next) => {
            setLocale(next as Locale);
            update.mutate(
              { locale: next },
              {
                onSuccess: () => toast.success(t("profile.language.saved")),
                onError: (err) => toast.error(errorMessage(err)),
              },
            );
          }}
        >
          <SelectTrigger
            id="locale-select"
            className="w-48"
            aria-label={t("language.label")}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LOCALES.map((l) => (
              <SelectItem key={l} value={l}>
                {vocab.label("lang", l)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </Card>
  );
}

type Profile = NonNullable<ReturnType<typeof useProfile>["data"]>;

function ContactCard({ profile }: { profile: Profile }) {
  const { t } = useTranslation();
  const update = useUpdateProfile();

  return (
    <Card className="space-y-3 p-4 shadow-sm">
      <div>
        <h2 className="font-serif text-2xl">{t("profile.contact.title")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("profile.contact.detail")}
        </p>
      </div>
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          const d = new FormData(e.currentTarget);
          update.mutate(
            {
              phone: String(d.get("phone") || ""),
              whatsapp: String(d.get("whatsapp") || ""),
              telegram: String(d.get("telegram") || ""),
              instagram: String(d.get("instagram") || ""),
              social_visibility: String(d.get("social_visibility")),
              shared_contact_channels: d.getAll("shared_contact_channels").map(String),
            },
            {
              onSuccess: () => toast.success(t("profile.contact.saved")),
              onError: (err) => toast.error(errorMessage(err)),
            },
          );
        }}
      >
        <Input
          name="phone"
          type="tel"
          inputMode="tel"
          defaultValue={profile.phone ?? ""}
          placeholder={t("profile.contact.phonePlaceholder")}
        />
        <Input
          name="whatsapp"
          type="tel"
          inputMode="tel"
          defaultValue={profile.whatsapp ?? ""}
          placeholder={t("profile.contact.whatsappPlaceholder")}
        />
        {/* The format is the whole point: a national number silently fails to open WhatsApp
            or a tel: link on someone else's phone (client feedback 2026-08-17). */}
        <p className="text-xs text-muted-foreground">
          {t("profile.contact.phoneHint")}
        </p>
        <Input
          name="telegram"
          defaultValue={profile.telegram ?? ""}
          placeholder={t("profile.contact.telegramPlaceholder")}
        />
        <Input
          name="instagram"
          defaultValue={profile.instagram ?? ""}
          placeholder={t("profile.contact.instagramPlaceholder")}
        />
        <fieldset className="space-y-2 rounded-lg border p-3">
          <legend className="px-1 text-sm font-semibold">{t("beta.profile.shared")}</legend>
          <p className="text-xs text-muted-foreground">{t("beta.profile.sharedHint")}</p>
          <div className="flex flex-wrap gap-2">
            {CONTACT_CHANNELS.map((c) => (
              <label
                key={c.value}
                className="flex cursor-pointer items-center gap-2 rounded-full border bg-background px-3 py-1.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-accent"
              >
                <input
                  type="checkbox"
                  name="shared_contact_channels"
                  value={c.value}
                  defaultChecked={profile.shared_contact_channels.includes(c.value)}
                  className="accent-primary"
                />
                {t(c.labelKey)}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Label>{t("profile.contact.visibility")}</Label>
          <SelectField
            name="social_visibility"
            ariaLabel={t("profile.contact.visibility")}
            defaultValue={profile.social_visibility}
            // Wide enough for the longest option in all three languages — it used to clip to
            // "Visible par mes matc" (client audit 2026-08-17).
            className="w-60"
            options={[
              {
                value: "matches_only",
                label: t("profile.contact.visibility.matches"),
              },
              { value: "never", label: t("profile.contact.visibility.never") },
            ]}
          />
        </div>
        <Button type="submit" size="sm" disabled={update.isPending}>
          {t("action.save")}
        </Button>
      </form>
    </Card>
  );
}

// Avatar (used in match + attendee lists, ADR-024) + display name.
function IdentityCard({ profile }: { profile: Profile }) {
  const { t } = useTranslation();
  const upload = useUploadAvatar();
  const update = useUpdateProfile();
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <Card className="space-y-3 p-4 shadow-sm">
      <h2 className="font-serif text-2xl">{t("profile.identity.title")}</h2>
      <div className="flex items-center gap-4">
        <UserAvatar
          name={profile.display_name}
          src={profile.avatar_url}
          className="size-16"
        />
        <div className="space-y-1">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              upload.mutate(file, {
                onSuccess: () => toast.success(t("profile.photoSaved")),
                onError: (err) => toast.error(errorMessage(err)),
              });
              e.target.value = "";
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={upload.isPending}
            onClick={() => fileRef.current?.click()}
          >
            {upload.isPending && (
              <Loader2 className="mr-1.5 size-4 animate-spin" />
            )}
            {t("profile.changePhoto")}
          </Button>
          <p className="text-xs text-muted-foreground">{t("profile.photoHint")}</p>
        </div>
      </div>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const d = new FormData(e.currentTarget);
          update.mutate(
            {
              display_name: String(d.get("display_name") || ""),
              bio: String(d.get("bio") || ""),
            },
            {
              onSuccess: () => toast.success(t("profile.saved")),
              onError: (err) => toast.error(errorMessage(err)),
            },
          );
        }}
      >
        <div className="space-y-1">
          <Label htmlFor="display_name">{t("profile.displayName")}</Label>
          <Input
            id="display_name"
            name="display_name"
            defaultValue={profile.display_name}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="bio">{t("profile.bio")}</Label>
          <Textarea
            id="bio"
            name="bio"
            defaultValue={profile.bio ?? ""}
            placeholder={t("profile.bioPlaceholder")}
          />
        </div>
        <Button type="submit" size="sm" disabled={update.isPending}>
          {t("action.save")}
        </Button>
      </form>
    </Card>
  );
}

// Static categories (controlled taxonomy) + free-text interest tags — both feed BGE matching
// (ADR-019). Saved together.
function InterestsCard({ profile }: { profile: Profile }) {
  const { t } = useTranslation();
  const categories = useCategories();
  const categoryLabel = useCategoryLabel();
  const update = useUpdateProfile();
  const [selected, setSelected] = useState<string[]>(
    profile.preferred_category_slugs,
  );
  const [interests, setInterests] = useState<string[]>(profile.interests);
  const [draft, setDraft] = useState("");

  function toggle(slug: string) {
    setSelected((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug],
    );
  }
  function addInterest() {
    const v = draft.trim();
    if (v && !interests.includes(v)) setInterests((prev) => [...prev, v]);
    setDraft("");
  }

  return (
    <Card className="space-y-4 p-4 shadow-sm">
      <div>
        <h2 className="font-serif text-2xl">{t("profile.interests.title")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("profile.interests.detail")}
        </p>
      </div>

      <div className="space-y-1.5">
        <Label>{t("profile.interests.categories")}</Label>
        <div className="flex flex-wrap gap-2 text-sm">
          {(categories.data ?? []).map((c) => {
            const on = selected.includes(c.slug);
            return (
              <Label
                key={c.slug}
                htmlFor={`pref-${c.slug}`}
                // A selected chip is filled, not just ticked: as plain outlined pills with a
                // small box, multi-select read as a radio group (client audit 2026-08-17).
                className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 font-normal transition ${
                  on
                    ? "border-brand bg-brand/15 text-brand-ink"
                    : "hover:bg-secondary/60"
                }`}
              >
                <Checkbox
                  id={`pref-${c.slug}`}
                  checked={on}
                  onCheckedChange={() => toggle(c.slug)}
                />
                {categoryLabel(c.slug)}
              </Label>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="interest-draft">{t("profile.interests.tags")}</Label>
        <div className="flex gap-2">
          <Input
            id="interest-draft"
            value={draft}
            placeholder={t("profile.interests.tagPlaceholder")}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addInterest();
              }
            }}
          />
          <Button type="button" variant="outline" onClick={addInterest}>
            {t("profile.interests.add")}
          </Button>
        </div>
        {interests.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {interests.map((tag) => (
              <Badge key={tag} variant="secondary" className="gap-1 font-normal">
                {tag}
                <button
                  type="button"
                  aria-label={t("profile.interests.remove", { tag })}
                  onClick={() =>
                    setInterests((prev) => prev.filter((x) => x !== tag))
                  }
                  className="text-muted-foreground hover:text-destructive"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ))}
          </div>
        )}
      </div>

      <Button
        size="sm"
        disabled={update.isPending}
        onClick={() =>
          update.mutate(
            { preferred_category_slugs: selected, interests },
            {
              onSuccess: () => toast.success(t("profile.interests.saved")),
              onError: (err) => toast.error(errorMessage(err)),
            },
          )
        }
      >
        {t("action.save")}
      </Button>
    </Card>
  );
}
