import { BadgeCheck, Copy } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  type AdminPartner,
  type Invite,
  useAdminPartner,
  useDeletePartner,
  useInvitationAction,
  useInvitePartner,
  usePartnerHistory,
  usePartnerInvitations,
  usePartnerStatusAction,
  useSetPartnerType,
  useSetPartnerVerified,
} from "@/lib/queries";
import { useFormat } from "@/lib/use-format";

import { copyText } from "./invite-partner-dialog";
import { PartnerStatusBadge } from "./partner-status-badge";

// Fiche partenaire, lot 1 (ADR-111): header with status / code / type / badge and the lifecycle
// actions, « Membres et accès » and « Historique ». The full fiche (offers, affiliation) is lot 2.
export function PartnerSheet({
  id,
  onClose,
  onEditProfile,
}: {
  id: string | null;
  onClose: () => void;
  onEditProfile: (id: string) => void;
}) {
  const { t } = useTranslation();
  const partner = useAdminPartner(id);
  const p = partner.data;

  return (
    <Sheet open={id !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2 font-serif text-2xl">
            {p?.name ?? t("admin.partners.title")}
            {p?.verified_at && (
              <BadgeCheck
                className="size-5 text-primary"
                aria-label={t("admin.partners.verified")}
              />
            )}
          </SheetTitle>
          <SheetDescription>
            {p && <PartnerStatusBadge status={p.status} />}
          </SheetDescription>
        </SheetHeader>
        {!p ? (
          <Skeleton className="mt-4 h-40 w-full" />
        ) : (
          <div className="mt-4 space-y-4 px-4 pb-6">
            <PartnerHeader
              partner={p}
              onClose={onClose}
              onEditProfile={onEditProfile}
            />
            <Tabs defaultValue="members">
              <TabsList>
                <TabsTrigger value="members">
                  {t("admin.partners.tab.members")}
                </TabsTrigger>
                <TabsTrigger value="history">
                  {t("admin.partners.tab.history")}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="members">
                <MembersTab partner={p} />
              </TabsContent>
              <TabsContent value="history">
                <HistoryTab partnerId={p.id} />
              </TabsContent>
            </Tabs>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function PartnerHeader({
  partner: p,
  onClose,
  onEditProfile,
}: {
  partner: AdminPartner;
  onClose: () => void;
  onEditProfile: (id: string) => void;
}) {
  const { t } = useTranslation();
  const status = usePartnerStatusAction();
  const del = useDeletePartner();
  const setType = useSetPartnerType();
  const setVerified = useSetPartnerVerified();
  const onError = (err: unknown) => toast.error(errorMessage(err));
  const run = (action: "suspend" | "reactivate" | "archive", done: string) =>
    status.mutate(
      { id: p.id, action },
      { onSuccess: () => toast.success(done), onError },
    );

  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground">
          {t("admin.partners.code")} :
        </span>
        <span className="font-mono font-semibold" data-testid="partner-code">
          {p.code}
        </span>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            void copyText(p.join_url, t("admin.partners.linkCopied"))
          }
        >
          <Copy className="size-4" /> {t("admin.partners.copyLink")}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2">
          <Switch
            checked={p.type === "city_connector"}
            disabled={setType.isPending}
            onCheckedChange={(on) =>
              setType.mutate(
                { id: p.id, type: on ? "city_connector" : "partenaire" },
                { onError },
              )
            }
          />
          {t("admin.partners.type.city_connector")}
        </label>
        <label className="flex items-center gap-2">
          <Switch
            checked={p.verified_at !== null && p.verified_at !== undefined}
            disabled={setVerified.isPending}
            onCheckedChange={(on) =>
              setVerified.mutate({ id: p.id, verified: on }, { onError })
            }
          />
          {t("admin.partners.verified")}
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => onEditProfile(p.id)}>
          {t("admin.partners.editProfile")}
        </Button>
        {p.status === "suspended" ? (
          <Button
            size="sm"
            disabled={status.isPending}
            onClick={() =>
              run(
                "reactivate",
                t("admin.partners.reactivated", { name: p.name }),
              )
            }
          >
            {t("admin.partners.reactivate")}
          </Button>
        ) : (
          p.status !== "archived" && (
            <ConfirmDialog
              trigger={
                <Button size="sm" variant="outline" disabled={status.isPending}>
                  {t("admin.partners.suspend")}
                </Button>
              }
              title={t("admin.partners.suspendTitle", { name: p.name })}
              description={t("admin.partners.suspendDetail")}
              confirmLabel={t("admin.partners.suspend")}
              onConfirm={() =>
                run("suspend", t("admin.partners.suspended", { name: p.name }))
              }
            />
          )
        )}
        {p.status !== "archived" && (
          <ConfirmDialog
            destructive
            trigger={
              <Button size="sm" variant="outline" disabled={status.isPending}>
                {t("admin.partners.archive")}
              </Button>
            }
            title={t("admin.partners.archiveTitle", { name: p.name })}
            description={t("admin.partners.archiveDetail")}
            confirmLabel={t("admin.partners.archive")}
            onConfirm={() =>
              run("archive", t("admin.partners.archived", { name: p.name }))
            }
          />
        )}
        <ConfirmDialog
          destructive
          trigger={
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive"
              disabled={del.isPending}
            >
              {t("admin.partners.delete")}
            </Button>
          }
          title={t("admin.partners.deleteTitle", { name: p.name })}
          description={t("admin.partners.deleteDetail")}
          confirmLabel={t("admin.partners.delete")}
          onConfirm={() =>
            del.mutate(p.id, {
              onSuccess: () => {
                toast.success(t("admin.partners.deleted", { name: p.name }));
                onClose();
              },
              onError,
            })
          }
        />
      </div>
    </div>
  );
}

function MembersTab({ partner: p }: { partner: AdminPartner }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const invitations = usePartnerInvitations(p.id);
  const action = useInvitationAction();
  const invite = useInvitePartner();
  const onError = (err: unknown) => toast.error(errorMessage(err));

  return (
    <div className="space-y-4 text-sm">
      <div>
        <h3 className="mb-1 font-medium">{t("admin.partners.members")}</h3>
        {p.members.length === 0 ? (
          <p className="text-muted-foreground">
            {t("admin.partners.noMembers")}
          </p>
        ) : (
          <ul className="space-y-1">
            {p.members.map((m) => (
              <li key={m.email} className="flex justify-between gap-2">
                <span>{m.email}</span>
                <span className="text-muted-foreground">{m.role}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h3 className="mb-1 font-medium">{t("admin.partners.invitations")}</h3>
        <ul className="space-y-2">
          {(invitations.data ?? []).map((i: Invite) => (
            <li key={i.id} className="space-y-1 rounded-md border p-2">
              <div className="flex flex-wrap justify-between gap-2">
                <span>{i.email ?? t("admin.partners.openLink")}</span>
                <Badge variant="outline" className="font-normal">
                  {t(
                    `admin.partners.inviteStatus.${i.status}` as "admin.partners.inviteStatus.pending",
                  )}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {i.created_at &&
                  t("admin.partners.sentOn", {
                    date: fmt.dateTime(i.created_at),
                  })}
                {i.reminded_at &&
                  ` · ${t("admin.partners.remindedOn", { date: fmt.dateTime(i.reminded_at) })}`}
                {i.status === "pending" &&
                  ` · ${t("admin.partners.expiresOn", { date: fmt.dateTime(i.expires_at) })}`}
              </p>
              {i.status === "pending" && (
                <div className="flex flex-wrap gap-1">
                  {i.email && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={action.isPending}
                      onClick={() =>
                        action.mutate(
                          {
                            partnerId: p.id,
                            invitationId: i.id,
                            action: "remind",
                          },
                          {
                            onSuccess: () =>
                              toast.success(t("admin.partners.reminded")),
                            onError,
                          },
                        )
                      }
                    >
                      {t("admin.partners.remind")}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void copyText(i.url, t("admin.partners.linkCopied"))
                    }
                  >
                    {t("admin.partners.copyLink")}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    disabled={action.isPending}
                    onClick={() =>
                      action.mutate(
                        {
                          partnerId: p.id,
                          invitationId: i.id,
                          action: "cancel",
                        },
                        { onError },
                      )
                    }
                  >
                    {t("admin.partners.cancelInvite")}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>

      {p.status !== "archived" && p.status !== "suspended" && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const email = String(new FormData(form).get("email") ?? "").trim();
            invite.mutate(
              { partnerId: p.id, email: email || null },
              {
                onSuccess: (res) => {
                  form.reset();
                  void invitations.refetch();
                  if (!res.emailed)
                    void copyText(res.url, t("admin.partners.linkCopied"));
                },
                onError,
              },
            );
          }}
        >
          <Input
            name="email"
            type="email"
            placeholder={t("admin.partners.invitePlaceholder")}
            aria-label={t("admin.partners.invitePlaceholder")}
            className="max-w-xs"
          />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={invite.isPending}
          >
            {t("admin.partners.generateInvite")}
          </Button>
        </form>
      )}
    </div>
  );
}

function HistoryTab({ partnerId }: { partnerId: string }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const history = usePartnerHistory(partnerId);
  const rows = history.data ?? [];
  if (history.isLoading) return <Skeleton className="h-24 w-full" />;
  if (rows.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        {t("admin.partners.noHistory")}
      </p>
    );
  return (
    <ul className="space-y-2 text-sm" data-testid="partner-history">
      {rows.map((h) => (
        <li key={h.id} className="rounded-md border p-2">
          <div className="flex flex-wrap justify-between gap-2">
            <span className="font-medium">
              {t(
                `admin.partners.action.${h.action}` as "admin.partners.action.partner_created",
              )}
            </span>
            <span className="text-xs text-muted-foreground">
              {fmt.dateTime(h.created_at)}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            {h.author_name || h.author_email}
          </p>
          {(h.before || h.after) && (
            <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-2 text-xs">
              {Object.keys({ ...(h.before ?? {}), ...(h.after ?? {}) }).map(
                (k) => (
                  <div key={k} className="contents">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="break-all">
                      {fmtValue(h.before?.[k])} → {fmtValue(h.after?.[k])}
                    </dd>
                  </div>
                ),
              )}
            </dl>
          )}
        </li>
      ))}
    </ul>
  );
}

function fmtValue(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}
