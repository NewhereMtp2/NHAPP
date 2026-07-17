import { Loader2, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { DataPrivacySection } from "@/components/account/data-privacy";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { PLAN_LABELS } from "@/lib/constants";
import { errorMessage } from "@/lib/errors";
import {
  useCancelSubscription,
  useCategories,
  useProfile,
  useSubscription,
  useUpdateProfile,
  useUploadAvatar,
} from "@/lib/queries";

// Account screen: identity (avatar/name), interests (categories + free-text tags for matching),
// contact details (revealed to matches), subscription management, GDPR actions.
export default function ProfileRoute() {
  const profile = useProfile();
  const subscription = useSubscription();
  const updateProfile = useUpdateProfile();
  const cancelSubscription = useCancelSubscription();
  const busy = updateProfile.isPending || cancelSubscription.isPending;

  function doCancelSubscription() {
    if (
      !window.confirm(
        "Annuler ton abonnement ? Tu gardes l'accès jusqu'à la fin de la période déjà payée, puis il ne sera pas renouvelé.",
      )
    )
      return;
    cancelSubscription.mutate(undefined, {
      onSuccess: () =>
        toast.success(
          "Abonnement annulé : accès maintenu jusqu'à la fin de la période en cours.",
        ),
      onError: (e) => toast.error(errorMessage(e)),
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Ton profil"
        title="Mon"
        accent="compte"
        subtitle="Ton profil personnel de membre — nom, photo, centres d'intérêt, abonnement. Si tu gères aussi une structure, sa fiche publique se modifie depuis l'espace Partenaire."
      />
      {profile.data && <IdentityCard profile={profile.data} />}
      <LanguageCard />
      {profile.data && <InterestsCard profile={profile.data} />}

      {profile.data && (
        <Card className="space-y-3 p-4 shadow-sm">
          <div>
            <h2 className="font-serif text-2xl">Mes coordonnées</h2>
            <p className="text-sm text-muted-foreground">
              Révélées à tes connexions (matchs) selon ta préférence. Laisse un
              champ vide pour ne pas le partager.
            </p>
          </div>
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              updateProfile.mutate(
                {
                  phone: String(d.get("phone") || ""),
                  whatsapp: String(d.get("whatsapp") || ""),
                  telegram: String(d.get("telegram") || ""),
                  instagram: String(d.get("instagram") || ""),
                  social_visibility: String(d.get("social_visibility")),
                },
                {
                  onSuccess: () => toast.success("Coordonnées enregistrées."),
                  onError: (err) => toast.error(errorMessage(err)),
                },
              );
            }}
          >
            <Input
              name="phone"
              defaultValue={profile.data.phone ?? ""}
              placeholder="Téléphone"
            />
            <Input
              name="whatsapp"
              defaultValue={profile.data.whatsapp ?? ""}
              placeholder="WhatsApp"
            />
            <Input
              name="telegram"
              defaultValue={profile.data.telegram ?? ""}
              placeholder="Telegram (@pseudo)"
            />
            <Input
              name="instagram"
              defaultValue={profile.data.instagram ?? ""}
              placeholder="Instagram (@pseudo)"
            />
            <div className="flex items-center gap-2 text-sm">
              <Label>Visibilité</Label>
              <SelectField
                name="social_visibility"
                ariaLabel="Visibilité"
                defaultValue={profile.data.social_visibility}
                options={[
                  { value: "matches_only", label: "Visible par mes matchs" },
                  { value: "never", label: "Jamais" },
                ]}
              />
            </div>
            <Button type="submit" size="sm" disabled={busy}>
              Enregistrer
            </Button>
          </form>
        </Card>
      )}

      {subscription.data && subscription.data.status !== "none" && (
        <Card className="space-y-2 p-4 shadow-sm">
          <h2 className="font-serif text-2xl">Abonnement</h2>
          {subscription.data.cancel_at_period_end ? (
            <p className="text-sm text-muted-foreground">
              Abonnement {PLAN_LABELS[subscription.data.plan ?? ""] ?? ""}{" "}
              annulé.
              {subscription.data.current_period_end
                ? ` Accès maintenu jusqu'au ${new Date(
                    subscription.data.current_period_end,
                  ).toLocaleDateString()}, sans renouvellement.`
                : " Il ne sera pas renouvelé."}
            </p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                Abonnement {PLAN_LABELS[subscription.data.plan ?? ""] ?? ""}{" "}
                actif.
                {subscription.data.current_period_end
                  ? ` Prochain renouvellement le ${new Date(
                      subscription.data.current_period_end,
                    ).toLocaleDateString()}.`
                  : ""}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={doCancelSubscription}
                disabled={busy}
              >
                Annuler l'abonnement
              </Button>
            </>
          )}
        </Card>
      )}

      <DataPrivacySection />
    </div>
  );
}

// Preferred display language (user.md): drives the UI, content display and pushes (ADR-022).
function LanguageCard() {
  const { locale, setLocale } = useTranslation();
  const update = useUpdateProfile();
  return (
    <Card className="space-y-3 p-4 shadow-sm">
      <div>
        <h2 className="font-serif text-2xl">Langue</h2>
        <p className="text-sm text-muted-foreground">
          Ta langue d'affichage et de tes notifications.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Label htmlFor="locale-select">Langue préférée</Label>
        <Select
          value={locale}
          onValueChange={(next) => {
            setLocale(next as Locale);
            update.mutate(
              { locale: next },
              {
                onSuccess: () => toast.success("Langue enregistrée."),
                onError: (err) => toast.error(errorMessage(err)),
              },
            );
          }}
        >
          <SelectTrigger id="locale-select" className="w-40" aria-label="Langue">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LOCALES.map((l) => (
              <SelectItem key={l} value={l}>
                {LOCALE_LABELS[l]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </Card>
  );
}

const LOCALE_LABELS: Record<string, string> = {
  fr: "Français",
  en: "English",
  es: "Español",
};

type Profile = NonNullable<ReturnType<typeof useProfile>["data"]>;

// Avatar (used in match + attendee lists, ADR-024) + display name.
function IdentityCard({ profile }: { profile: Profile }) {
  const upload = useUploadAvatar();
  const update = useUpdateProfile();
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <Card className="space-y-3 p-4 shadow-sm">
      <h2 className="font-serif text-2xl">Mon profil</h2>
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
                onSuccess: () => toast.success("Photo mise à jour."),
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
            Changer la photo
          </Button>
          <p className="text-xs text-muted-foreground">
            Visible par les autres participant·es de tes événements.
          </p>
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
              onSuccess: () => toast.success("Profil enregistré."),
              onError: (err) => toast.error(errorMessage(err)),
            },
          );
        }}
      >
        <div className="space-y-1">
          <Label htmlFor="display_name">Nom affiché</Label>
          <Input
            id="display_name"
            name="display_name"
            defaultValue={profile.display_name}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="bio">Bio</Label>
          <Textarea
            id="bio"
            name="bio"
            defaultValue={profile.bio ?? ""}
            placeholder="Quelques mots sur toi (visible sur ton profil public)…"
          />
        </div>
        <Button type="submit" size="sm" disabled={update.isPending}>
          Enregistrer
        </Button>
      </form>
    </Card>
  );
}

// Static categories (controlled taxonomy) + free-text interest tags — both feed BGE matching
// (ADR-019). Saved together.
function InterestsCard({ profile }: { profile: Profile }) {
  const categories = useCategories();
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
        <h2 className="font-serif text-2xl">Centres d'intérêt</h2>
        <p className="text-sm text-muted-foreground">
          Tes catégories et tes tags servent à te recommander des événements et
          à te connecter aux bonnes personnes.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label>Catégories</Label>
        <div className="flex flex-wrap gap-2 text-sm">
          {(categories.data ?? []).map((c) => (
            <Label
              key={c.slug}
              htmlFor={`pref-${c.slug}`}
              className="flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 font-normal"
            >
              <Checkbox
                id={`pref-${c.slug}`}
                checked={selected.includes(c.slug)}
                onCheckedChange={() => toggle(c.slug)}
              />
              {c.label}
            </Label>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="interest-draft">Tags libres</Label>
        <div className="flex gap-2">
          <Input
            id="interest-draft"
            value={draft}
            placeholder="ex. musique live, vin nature…"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addInterest();
              }
            }}
          />
          <Button type="button" variant="outline" onClick={addInterest}>
            Ajouter
          </Button>
        </div>
        {interests.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {interests.map((tag) => (
              <Badge key={tag} variant="secondary" className="gap-1 font-normal">
                {tag}
                <button
                  type="button"
                  aria-label={`Retirer ${tag}`}
                  onClick={() =>
                    setInterests((prev) => prev.filter((t) => t !== tag))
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
              onSuccess: () => toast.success("Centres d'intérêt enregistrés."),
              onError: (err) => toast.error(errorMessage(err)),
            },
          )
        }
      >
        Enregistrer
      </Button>
    </Card>
  );
}
