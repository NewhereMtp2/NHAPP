import { Handshake } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import { PartnerProfileForm } from "@/components/partners/partner-profile-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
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
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  type Invite,
  useAdminPartners,
  useCreatePartner,
  useInvitePartner,
  usePartnerProfile,
  useRemovePartner,
  useUpdatePartnerProfile,
  useUploadPartnerLogo,
} from "@/lib/queries";

// Partner management: create partners + generate/email onboarding invitations.
export default function AdminPartnersRoute() {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const partners = useAdminPartners(search);
  const createPartner = useCreatePartner();
  const invite = useInvitePartner();
  const remove = useRemovePartner();
  const [invites, setInvites] = useState<Record<string, Invite>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const busy = createPartner.isPending || invite.isPending;
  const error =
    (partners.error as unknown) ?? createPartner.error ?? invite.error ?? null;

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
      <h1 className="font-serif text-3xl">{t("admin.partners.title")}</h1>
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
        <Input
          name="name"
          placeholder={t("admin.partners.namePlaceholder")}
          aria-label={t("admin.partners.namePlaceholder")}
          required
          className="max-w-xs"
        />
        <Input
          name="organization_name"
          placeholder={t("admin.partners.orgPlaceholder")}
          aria-label={t("admin.partners.orgPlaceholder")}
          className="max-w-xs"
        />
        <Button type="submit" size="sm" disabled={busy}>
          {t("action.create")}
        </Button>
      </form>

      <Input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={t("admin.partners.search")}
        className="max-w-sm"
        aria-label={t("admin.partners.search")}
      />

      {(partners.data ?? []).map((p) => (
        <div key={p.id} className="space-y-2 rounded-md border p-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">{p.name}</span>
              {p.account_created ? (
                <Badge variant="secondary" className="font-normal">
                  {t("admin.partners.accountCreated")}
                </Badge>
              ) : (
                <Badge variant="outline" className="font-normal">
                  {t("admin.partners.awaiting")}
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setEditingId(p.id)}
              >
                {t("admin.partners.editProfile")}
              </Button>
              <Button asChild size="sm" variant="ghost">
                <Link to={`/app/partners/${p.id}`}>
                  {t("admin.partners.viewProfile")}
                </Link>
              </Button>
              <ConfirmDialog
                destructive
                trigger={
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    disabled={remove.isPending}
                  >
                    {t("admin.partners.remove")}
                  </Button>
                }
                title={t("admin.partners.removeTitle", { name: p.name })}
                description={t("admin.partners.removeDetail")}
                confirmLabel={t("admin.partners.remove")}
                onConfirm={() =>
                  remove.mutate(p.id, {
                    onSuccess: () =>
                      toast.success(
                        t("admin.partners.removed", { name: p.name }),
                      ),
                    onError: (err) => toast.error(errorMessage(err)),
                  })
                }
              />
            </div>
          </div>

          <div className="text-xs">
            <span className="text-muted-foreground">
              {t("admin.partners.members")} :{" "}
            </span>
            {p.members.length === 0 ? (
              <span className="text-muted-foreground">
                {t("admin.partners.noMembers")}
              </span>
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
                ·{" "}
                {t("admin.partners.pendingInvites", {
                  count: p.pending_invites,
                })}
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
            <Input
              name="email"
              type="email"
              placeholder={t("admin.partners.invitePlaceholder")}
              aria-label={t("admin.partners.invitePlaceholder")}
              className="max-w-xs"
            />
            <Button type="submit" size="sm" variant="outline" disabled={busy}>
              {t("admin.partners.generateInvite")}
            </Button>
          </form>
          {invites[p.id] && (
            <div className="break-all rounded-md bg-secondary p-2 text-xs">
              {t("admin.partners.inviteLink")}
              {invites[p.id].emailed
                ? ` (${t("admin.partners.inviteEmailed")}) `
                : " "}
              :{" "}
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
          title={t("admin.partners.empty")}
          description={t("admin.partners.emptyHint")}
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
  const { t } = useTranslation();
  const profile = usePartnerProfile(id); // guarded by `enabled` until a partner is picked
  const update = useUpdatePartnerProfile(id ?? "");
  const uploadLogo = useUploadPartnerLogo(id ?? "");
  const p = profile.data;

  return (
    <Dialog open={id !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">
            {t("admin.partners.sheetTitle")}
          </DialogTitle>
          <DialogDescription>
            {t("admin.partners.sheetDetail")}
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
                onSuccess: () => toast.success(t("partner.profile.logoSaved")),
                onError: (err) => toast.error(errorMessage(err)),
              })
            }
            onSubmit={(values) =>
              update.mutate(values, {
                onSuccess: () => {
                  toast.success(t("admin.partners.saved"));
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
