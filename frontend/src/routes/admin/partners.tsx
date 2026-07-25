import { Handshake } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import { PartnerProfileForm } from "@/components/partners/partner-profile-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/lib/errors";
import {
  type Invite,
  useAdminPartners,
  useCreatePartner,
  useInvitePartner,
  usePartnerProfile,
  useUpdatePartnerProfile,
  useUploadPartnerLogo,
} from "@/lib/queries";

// Partner management: create partners + generate/email onboarding invitations.
export default function AdminPartnersRoute() {
  const [search, setSearch] = useState("");
  const partners = useAdminPartners(search);
  const createPartner = useCreatePartner();
  const invite = useInvitePartner();
  const [invites, setInvites] = useState<Record<string, Invite>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const busy = createPartner.isPending || invite.isPending;
  const error =
    (partners.error as unknown) ??
    createPartner.error ??
    invite.error ??
    null;

  function submitPartner(form: HTMLFormElement) {
    const data = new FormData(form);
    createPartner.mutate(
      {
        name: data.get("name"),
        organization_name: data.get("organization_name") || null,
      },
      { onSuccess: () => form.reset() },
    );
  }

  function submitInvite(partnerId: string, email: string) {
    invite.mutate(
      { partnerId, email: email || null },
      {
        onSuccess: (res) =>
          setInvites((prev) => ({ ...prev, [partnerId]: res })),
      },
    );
  }

  return (
    <section className="space-y-3">
      <h2 className="font-semibold">Partenaires</h2>
      {error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(error)}
        </p>
      )}
      <form
        className="flex flex-wrap items-end gap-2 rounded-md border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          submitPartner(e.currentTarget);
        }}
      >
        <input
          name="name"
          placeholder="Nom du partenaire"
          required
          className="rounded-md border p-2 text-sm"
        />
        <input
          name="organization_name"
          placeholder="Organisation (option.)"
          className="rounded-md border p-2 text-sm"
        />
        <Button type="submit" size="sm" disabled={busy}>
          Créer
        </Button>
      </form>

      <Input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Rechercher (nom, raison sociale, e-mail)…"
        className="max-w-sm"
        aria-label="Rechercher un partenaire"
      />

      {(partners.data ?? []).map((p) => (
        <div key={p.id} className="space-y-2 rounded-md border p-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">{p.name}</span>
              {p.account_created ? (
                <Badge variant="secondary" className="font-normal">
                  Compte créé
                </Badge>
              ) : (
                <Badge variant="outline" className="font-normal">
                  En attente
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setEditingId(p.id)}
              >
                Modifier la fiche
              </Button>
              <Button asChild size="sm" variant="ghost">
                <Link to={`/app/partners/${p.id}`}>Voir la fiche →</Link>
              </Button>
            </div>
          </div>

          <div className="text-xs">
            <span className="text-muted-foreground">Membres : </span>
            {p.members.length === 0 ? (
              <span className="text-muted-foreground">aucun</span>
            ) : (
              p.members.map((m) => (
                <span
                  key={m.email}
                  className="mr-1 inline-block rounded bg-secondary px-1.5 py-0.5"
                >
                  {m.email} ({m.role})
                </span>
              ))
            )}
            {p.pending_invites > 0 && (
              <span className="ml-1 text-muted-foreground">
                · {p.pending_invites} invitation(s) en attente
              </span>
            )}
          </div>

          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              submitInvite(p.id, String(fd.get("email") || ""));
            }}
          >
            <input
              name="email"
              type="email"
              placeholder="Email (option. → envoie un mail)"
              className="rounded-md border p-1.5 text-sm"
            />
            <Button type="submit" size="sm" variant="outline" disabled={busy}>
              Générer une invitation
            </Button>
          </form>
          {invites[p.id] && (
            <div className="break-all rounded-md bg-secondary p-2 text-xs">
              Lien d'invitation
              {invites[p.id].emailed ? " (email envoyé) " : " "}:{" "}
              <a className="text-primary underline" href={invites[p.id].url}>
                {invites[p.id].url}
              </a>
            </div>
          )}
        </div>
      ))}
      {(partners.data ?? []).length === 0 && (
        <EmptyState
          icon={Handshake}
          title="Aucun partenaire"
          description="Crée un premier partenaire avec le formulaire ci-dessus, puis invite-le."
        />
      )}

      <EditPartnerDialog id={editingId} onClose={() => setEditingId(null)} />
    </section>
  );
}

// A NewHere admin edits a partner's public page — logo, description, links — without waiting for
// the partner to log in (client feedback 2026-07-25). The API already allowed it: PATCH
// /partner/profile/{id} accepts admin roles and get_managed_partner lets a staff user through for
// a partner in a city they administer. Only the screen was missing.
function EditPartnerDialog({
  id,
  onClose,
}: {
  id: string | null;
  onClose: () => void;
}) {
  const profile = usePartnerProfile(id); // guarded by `enabled` until a partner is picked
  const update = useUpdatePartnerProfile(id ?? "");
  const uploadLogo = useUploadPartnerLogo(id ?? "");
  const p = profile.data;

  return (
    <Dialog open={id !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">
            Fiche partenaire
          </DialogTitle>
          <DialogDescription>
            La page publique du partenaire, vue par les membres.
          </DialogDescription>
        </DialogHeader>
        {profile.isLoading || !p ? (
          <div className="space-y-2">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : (
          <PartnerProfileForm
            profile={p}
            submitting={update.isPending}
            uploadingLogo={uploadLogo.isPending}
            onLogoChange={(file) =>
              uploadLogo.mutate(file, {
                onSuccess: () => toast.success("Logo mis à jour."),
                onError: (err) => toast.error(errorMessage(err)),
              })
            }
            onSubmit={(values) =>
              update.mutate(values, {
                onSuccess: () => {
                  toast.success("Fiche partenaire enregistrée.");
                  onClose();
                },
                onError: (err) => toast.error(errorMessage(err)),
              })
            }
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
