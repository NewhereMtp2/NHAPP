import { Loader2 } from "lucide-react";
import { useRef } from "react";
import { useOutletContext } from "react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/ui/user-avatar";
import { LANGUAGES } from "@/lib/constants";
import { errorMessage } from "@/lib/errors";
import {
  usePartnerProfile,
  useUpdatePartnerProfile,
  useUploadPartnerLogo,
} from "@/lib/queries";
import type { PartnerOutletContext } from "@/routes/partner/layout";

// Partner public profile (partner.md): logo, description, address, website, social links.
export default function PartnerProfileRoute() {
  const { partner } = useOutletContext<PartnerOutletContext>();
  const profile = usePartnerProfile(partner.id);
  const update = useUpdatePartnerProfile(partner.id);
  const uploadLogo = useUploadPartnerLogo(partner.id);
  const fileRef = useRef<HTMLInputElement>(null);

  const p = profile.data;

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h2 className="font-serif text-2xl">Profil partenaire</h2>
        <p className="max-w-prose text-sm text-muted-foreground">
          La fiche publique de ta structure, vue par les membres sur tes
          événements et tes Services & Produits. Distincte de ton compte personnel (nom,
          photo, abonnement), qui se gère dans l'espace membre.
        </p>
      </div>
      {!p ? (
        <div className="space-y-2">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : (
        <Card className="space-y-4 p-4 shadow-sm">
          <div className="flex items-center gap-4">
            <UserAvatar name={p.name} src={p.logo_url} className="size-16" />
            <div className="space-y-1">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  uploadLogo.mutate(file, {
                    onSuccess: () => toast.success("Logo mis à jour."),
                    onError: (err) => toast.error(errorMessage(err)),
                  });
                  e.target.value = "";
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploadLogo.isPending}
                onClick={() => fileRef.current?.click()}
              >
                {uploadLogo.isPending && (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                )}
                Changer le logo
              </Button>
            </div>
          </div>

          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              update.mutate(
                {
                  name: String(d.get("name") || ""),
                  description: String(d.get("description") || ""),
                  address: String(d.get("address") || ""),
                  website_url: String(d.get("website_url") || ""),
                  instagram: String(d.get("instagram") || ""),
                  facebook: String(d.get("facebook") || ""),
                  linkedin: String(d.get("linkedin") || ""),
                  languages: d.getAll("languages").map(String),
                },
                {
                  onSuccess: () => toast.success("Profil enregistré."),
                  onError: (err) => toast.error(errorMessage(err)),
                },
              );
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
            <Button type="submit" size="sm" disabled={update.isPending}>
              Enregistrer
            </Button>
          </form>
        </Card>
      )}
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
