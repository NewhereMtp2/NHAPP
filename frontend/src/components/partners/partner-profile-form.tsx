import { Loader2 } from "lucide-react";
import { useRef } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/ui/user-avatar";
import { LANGUAGES } from "@/lib/constants";
import type { Schemas } from "@/lib/api-schemas";

export type PartnerProfileValues = {
  name: string;
  description: string;
  address: string;
  website_url: string;
  instagram: string;
  facebook: string;
  linkedin: string;
  languages: string[];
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
  submitLabel = "Enregistrer",
}: {
  profile: Schemas["PartnerProfile"];
  submitting: boolean;
  uploadingLogo?: boolean;
  onLogoChange?: (file: File) => void; // omit → no logo control
  onSubmit: (values: PartnerProfileValues) => void;
  submitLabel?: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const p = profile;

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
              {uploadingLogo && <Loader2 className="mr-1.5 size-4 animate-spin" />}
              Changer le logo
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
            languages: d.getAll("languages").map(String),
          });
        }}
      >
        <Field label="Nom" htmlFor="pp-name">
          <Input id="pp-name" name="name" defaultValue={p.name} />
        </Field>
        <Field label="Description de l'activité" htmlFor="pp-desc">
          <Textarea
            id="pp-desc"
            name="description"
            defaultValue={p.description ?? ""}
            placeholder="Présentez votre activité…"
          />
        </Field>
        <Field label="Adresse" htmlFor="pp-address">
          <Input
            id="pp-address"
            name="address"
            defaultValue={p.address ?? ""}
            placeholder="2 Place de la Comédie, Montpellier"
          />
        </Field>
        <Field label="Site web" htmlFor="pp-web">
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
        </div>
        <Field label="Langues parlées" htmlFor="pp-langs">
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
                {l.label}
              </label>
            ))}
          </div>
        </Field>
        <Button type="submit" size="sm" disabled={submitting}>
          {submitLabel}
        </Button>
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
