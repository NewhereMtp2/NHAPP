import { ArrowDown, ArrowUp, BadgeCheck, Copy, Handshake } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import {
  copyText,
  InvitePartnerDialog,
} from "@/components/admin/partners/invite-partner-dialog";
import { PartnerSheet } from "@/components/admin/partners/partner-sheet";
import {
  PARTNER_STATUSES,
  PartnerStatusBadge,
} from "@/components/admin/partners/partner-status-badge";
import { PartnerProfileForm } from "@/components/partners/partner-profile-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { type Column, ResponsiveTable } from "@/components/ui/responsive-table";
import { SelectField } from "@/components/ui/select-field";
import { Skeleton } from "@/components/ui/skeleton";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  type AdminPartner,
  useAdminPartners,
  usePartnerProfile,
  useRemindStaleInvitations,
  useUpdatePartnerProfile,
  useUploadPartnerLogo,
} from "@/lib/queries";

const ALL = "all";

// « Tous les partenaires » (ADR-111): server-side search / filters / sort / pagination, invite,
// stale-invitation banner, and the partner sheet (status actions, members, history).
export default function AdminPartnersRoute() {
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState(ALL);
  const [type, setType] = useState(ALL);
  const [period, setPeriod] = useState(ALL);
  const [sort, setSort] = useState("name");
  const [desc, setDesc] = useState(false);
  const [page, setPage] = useState(1);
  const [inviting, setInviting] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const remindAll = useRemindStaleInvitations();

  const partners = useAdminPartners({
    q,
    status: status === ALL ? undefined : status,
    type: type === ALL ? undefined : type,
    periodDays: period === ALL ? undefined : Number(period),
    sort,
    desc,
    page,
  });
  const data = partners.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  function sortBy(key: string) {
    if (sort === key) setDesc(!desc);
    else {
      setSort(key);
      setDesc(false);
    }
    setPage(1);
  }

  function header(key: string, label: string) {
    const Icon = desc ? ArrowDown : ArrowUp;
    return (
      <button
        type="button"
        className="inline-flex items-center gap-1 hover:underline"
        onClick={() => sortBy(key)}
        aria-sort={sort === key ? (desc ? "descending" : "ascending") : "none"}
      >
        {label}
        {sort === key && <Icon className="size-3" />}
      </button>
    );
  }

  const columns: Column<AdminPartner>[] = [
    {
      key: "name",
      header: header("name", t("admin.partners.col.partner")),
      cell: (p) => (
        <button
          type="button"
          className="inline-flex items-center gap-1 text-left font-medium hover:underline"
          onClick={() => setOpenId(p.id)}
        >
          {p.name}
          {p.verified_at && (
            <BadgeCheck
              className="size-4 text-primary"
              aria-label={t("admin.partners.verified")}
            />
          )}
          {p.type === "city_connector" && (
            <span className="text-xs font-normal text-muted-foreground">
              · {t("admin.partners.type.city_connector")}
            </span>
          )}
        </button>
      ),
    },
    {
      key: "code",
      header: header("code", t("admin.partners.code")),
      cell: (p) => (
        <button
          type="button"
          className="inline-flex items-center gap-1 font-mono text-xs hover:underline"
          title={t("admin.partners.copyLink")}
          onClick={() =>
            void copyText(p.join_url, t("admin.partners.linkCopied"))
          }
        >
          {p.code} <Copy className="size-3" />
        </button>
      ),
    },
    {
      key: "status",
      header: header("status", t("admin.partners.col.status")),
      cell: (p) => <PartnerStatusBadge status={p.status} />,
    },
    {
      key: "offers",
      header: header("offers_online", t("admin.partners.col.offers")),
      cell: (p) => p.offers_online,
      className: "tabular-nums",
    },
    {
      key: "participants",
      header: header("participants", t("admin.partners.col.participants")),
      cell: (p) => p.participants,
      className: "tabular-nums",
    },
    {
      key: "action",
      header: <span className="sr-only">{t("admin.partners.col.action")}</span>,
      cell: (p) => (
        <Button size="sm" variant="outline" onClick={() => setOpenId(p.id)}>
          {t(
            p.status === "to_invite"
              ? "admin.partners.do.invite"
              : p.status === "invited"
                ? "admin.partners.do.remind"
                : p.status === "suspended"
                  ? "admin.partners.do.reactivate"
                  : p.status === "archived"
                    ? "admin.partners.do.view"
                    : "admin.partners.do.manage",
          )}
        </Button>
      ),
    },
  ];

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-serif text-3xl">{t("admin.partners.title")}</h1>
        <Button onClick={() => setInviting(true)}>
          {t("admin.partners.invite.title")}
        </Button>
      </div>

      {data && data.stale_invites > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-premium/40 bg-premium/10 p-3 text-sm"
          role="status"
        >
          <span>
            {t("admin.partners.staleBanner", { count: data.stale_invites })}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={remindAll.isPending}
            onClick={() =>
              remindAll.mutate(undefined, {
                onSuccess: (r) =>
                  toast.success(
                    t("admin.partners.remindedAll", { count: r.reminded }),
                  ),
                onError: (err) => toast.error(errorMessage(err)),
              })
            }
          >
            {t("admin.partners.remindAll")}
          </Button>
        </div>
      )}

      {partners.error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(partners.error)}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder={t("admin.partners.search")}
          className="max-w-xs"
          aria-label={t("admin.partners.search")}
        />
        <SelectField
          name="status"
          defaultValue={ALL}
          ariaLabel={t("admin.partners.col.status")}
          className="w-44"
          onValueChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          options={[
            { value: ALL, label: t("admin.partners.filter.allStatuses") },
            ...PARTNER_STATUSES.map((s) => ({
              value: s,
              label: t(`admin.partners.status.${s}`),
            })),
          ]}
        />
        <SelectField
          name="type"
          defaultValue={ALL}
          ariaLabel={t("admin.partners.type")}
          className="w-44"
          onValueChange={(v) => {
            setType(v);
            setPage(1);
          }}
          options={[
            { value: ALL, label: t("admin.partners.filter.allTypes") },
            { value: "partenaire", label: t("admin.partners.type.partenaire") },
            {
              value: "city_connector",
              label: t("admin.partners.type.city_connector"),
            },
          ]}
        />
        <SelectField
          name="period"
          defaultValue={ALL}
          ariaLabel={t("admin.partners.filter.period")}
          className="w-44"
          onValueChange={(v) => {
            setPeriod(v);
            setPage(1);
          }}
          options={[
            { value: ALL, label: t("admin.partners.filter.allTime") },
            { value: "30", label: t("admin.partners.filter.30days") },
            { value: "365", label: t("admin.partners.filter.12months") },
          ]}
        />
      </div>

      {partners.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <ResponsiveTable
          columns={columns}
          rows={data?.items ?? []}
          getRowKey={(p) => p.id}
          empty={t("admin.partners.empty")}
          emptyIcon={Handshake}
          emptyHint={t("admin.partners.emptyHint")}
        />
      )}

      {data && data.total > data.page_size && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            {t("admin.partners.prev")}
          </Button>
          <span>{t("admin.partners.pageOf", { page, pages })}</span>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= pages}
            onClick={() => setPage(page + 1)}
          >
            {t("admin.partners.next")}
          </Button>
        </div>
      )}

      <InvitePartnerDialog open={inviting} onOpenChange={setInviting} />
      <PartnerSheet
        id={openId}
        onClose={() => setOpenId(null)}
        onEditProfile={setEditingId}
      />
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
