import { Users } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";

import { MemberSheet } from "@/components/admin/member-sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/ui/user-avatar";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import { useAdminUsers } from "@/lib/queries";
import { useVocabulary } from "@/lib/use-vocabulary";

/**
 * The members list (ADR-080).
 *
 * Every row opens a sheet: "pendant une bêta, votre principal travail sera de comprendre ce que
 * fait chaque testeur" — a table of emails could not answer that. Search matches a name as well
 * as an address, because after an event you have a name.
 */
export function AdminMembers() {
  const { t } = useTranslation();
  const vocab = useVocabulary();
  const [q, setQ] = useState("");
  // The moderation queue links here with ?member=<id>, so a report opens straight onto the sheet.
  const [params, setParams] = useSearchParams();
  const openId = params.get("member");
  const { data, error, isLoading } = useAdminUsers(q);
  const rows = data ?? [];

  function openMember(id: string | null) {
    const next = new URLSearchParams(params);
    if (id) next.set("member", id);
    else next.delete("member");
    setParams(next, { replace: true });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-serif text-3xl">{t("admin.members.title")}</h1>
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("admin.members.search")}
          aria-label={t("admin.members.search")}
          className="max-w-xs"
        />
      </div>

      {error && (
        <p className="text-sm text-destructive">{errorMessage(error)}</p>
      )}

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-xl" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Users}
          title={t("admin.members.empty")}
          description={t("admin.members.searchHint")}
        />
      ) : (
        <ResponsiveTable
          rows={rows}
          getRowKey={(u) => u.id}
          columns={[
            {
              key: "who",
              header: t("field.name"),
              cell: (u) => (
                <div className="flex items-center gap-2">
                  <UserAvatar
                    name={u.display_name}
                    src={u.avatar_url}
                    className="size-8 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="truncate font-medium">{u.display_name}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {u.email}
                    </div>
                  </div>
                </div>
              ),
            },
            {
              key: "subscription",
              header: t("subscription.title"),
              cell: (u) =>
                u.plan
                  ? `${vocab.label("plan", u.plan)} · ${vocab.label("subStatus", u.subscription_status)}`
                  : "—",
            },
            {
              key: "registrations",
              header: t("admin.member.registrations"),
              cell: (u) => u.registrations_count,
            },
            {
              key: "status",
              header: t("field.status"),
              cell: (u) => (
                <div className="flex flex-wrap justify-end gap-1 md:justify-start">
                  <Badge
                    variant={
                      u.status === "active" ? "secondary" : "destructive"
                    }
                    className="font-sans font-normal"
                  >
                    {vocab.label("accountStatus", u.status)}
                  </Badge>
                  {u.roles
                    .filter((r) => r !== "user")
                    .map((r) => (
                      <Badge
                        key={r}
                        variant="outline"
                        className="font-sans font-normal"
                      >
                        {r}
                      </Badge>
                    ))}
                </div>
              ),
            },
            {
              key: "open",
              header: "",
              cell: (u) => (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openMember(u.id)}
                >
                  {t("admin.members.open")}
                </Button>
              ),
            },
          ]}
        />
      )}

      <MemberSheet memberId={openId} onClose={() => openMember(null)} />
    </div>
  );
}
