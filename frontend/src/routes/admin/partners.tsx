import { Handshake } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/lib/errors";
import {
  type Invite,
  useAdminPartners,
  useCreatePartner,
  useInvitePartner,
} from "@/lib/queries";

// Partner management: create partners + generate/email onboarding invitations.
export default function AdminPartnersRoute() {
  const [search, setSearch] = useState("");
  const partners = useAdminPartners(search);
  const createPartner = useCreatePartner();
  const invite = useInvitePartner();
  const [invites, setInvites] = useState<Record<string, Invite>>({});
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
            <Button asChild size="sm" variant="ghost">
              <Link to={`/app/partners/${p.id}`}>Voir la fiche →</Link>
            </Button>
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
    </section>
  );
}
