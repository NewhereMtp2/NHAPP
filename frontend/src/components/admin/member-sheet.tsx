import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/ui/user-avatar";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  type AdminMemberDetail,
  useAdminMember,
  useDeleteMember,
  useSetMemberSuspension,
} from "@/lib/queries";
import { useCategoryLabel } from "@/lib/use-category-label";
import { useFormat } from "@/lib/use-format";
import { useVocabulary } from "@/lib/use-vocabulary";

/**
 * One account, whole (ADR-080).
 *
 * Read-only by design, with the two actions that are not — suspend/reinstate and delete — kept
 * behind confirmations at the bottom. During a beta the job is understanding what a tester did;
 * that needs their subscriptions, what they attended, who they met and what has been reported.
 */
export function MemberSheet({
  memberId,
  onClose,
}: {
  memberId: string | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const member = useAdminMember(memberId);

  return (
    <Sheet open={memberId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        {member.isLoading || !member.data ? (
          <div className="space-y-3 pt-6">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : member.error ? (
          <p className="pt-6 text-sm text-destructive">
            {errorMessage(member.error)}
          </p>
        ) : (
          <MemberBody member={member.data} onDeleted={onClose} />
        )}
        <SheetHeader className="sr-only">
          <SheetTitle>{t("admin.members.open")}</SheetTitle>
          <SheetDescription>{t("admin.members.title")}</SheetDescription>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  );
}

function MemberBody({
  member: m,
  onDeleted,
}: {
  member: AdminMemberDetail;
  onDeleted: () => void;
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const vocab = useVocabulary();
  const categoryLabel = useCategoryLabel();
  const suspend = useSetMemberSuspension();
  const del = useDeleteMember();
  const busy = suspend.isPending || del.isPending;
  const suspended = m.status === "suspended";
  const closed = m.status === "anonymized";

  const contacts = [
    m.phone && { label: t("field.phone"), value: m.phone },
    m.whatsapp && { label: "WhatsApp", value: m.whatsapp },
    m.telegram && { label: "Telegram", value: m.telegram },
    m.instagram && { label: "Instagram", value: m.instagram },
  ].filter(Boolean) as { label: string; value: string }[];

  return (
    <div className="space-y-5 py-6">
      <header className="flex items-start gap-3">
        <UserAvatar
          name={m.display_name}
          src={m.avatar_url}
          className="size-14"
        />
        <div className="min-w-0 space-y-1">
          <h2 className="font-serif text-2xl leading-tight">
            {m.display_name}
          </h2>
          <p className="truncate text-sm text-muted-foreground">{m.email}</p>
          <div className="flex flex-wrap gap-1">
            <Badge
              variant={m.status === "active" ? "secondary" : "destructive"}
              className="font-sans font-normal"
            >
              {vocab.label("accountStatus", m.status)}
            </Badge>
            <Badge variant="outline" className="font-sans font-normal">
              {vocab.label("lang", m.locale)}
            </Badge>
            {m.city_name && (
              <Badge variant="outline" className="font-sans font-normal">
                {m.city_name}
              </Badge>
            )}
            {m.roles
              .filter((r) => r !== "user")
              .map((r) => (
                <Badge
                  key={r}
                  className="border-transparent bg-brand/15 font-sans font-normal text-brand-ink"
                >
                  {r}
                </Badge>
              ))}
          </div>
          {m.created_at && (
            <p className="text-xs text-muted-foreground">
              {t("admin.member.since", { date: f.date(m.created_at) })}
            </p>
          )}
        </div>
      </header>

      {m.bio && <p className="whitespace-pre-line text-sm">{m.bio}</p>}

      <Section title={t("admin.member.contact")}>
        {contacts.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("admin.member.noContact")}
          </p>
        ) : (
          <dl className="space-y-1 text-sm">
            {contacts.map((c) => (
              <div key={c.label} className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{c.label}</dt>
                <dd className="font-medium">{c.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </Section>

      <Section title={t("admin.member.interests")}>
        <div className="flex flex-wrap gap-1.5">
          {m.preferred_categories.map((slug) => (
            <Badge
              key={slug}
              variant="secondary"
              className="font-sans font-normal"
            >
              {categoryLabel(slug)}
            </Badge>
          ))}
          {m.interests.map((tag) => (
            <Badge
              key={tag}
              variant="outline"
              className="font-sans font-normal"
            >
              {tag}
            </Badge>
          ))}
          {m.preferred_categories.length === 0 && m.interests.length === 0 && (
            <p className="text-sm text-muted-foreground">{t("state.empty")}</p>
          )}
        </div>
      </Section>

      <Section title={t("admin.member.subscriptions")}>
        {m.subscriptions.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("state.none")}</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {m.subscriptions.map((s) => (
              <li key={s.id} className="flex flex-wrap justify-between gap-2">
                <span>
                  {vocab.label("plan", s.plan)}{" "}
                  <Badge variant="outline" className="font-sans font-normal">
                    {vocab.label(
                      "subStatus",
                      s.cancel_at_period_end && s.status === "active"
                        ? "cancelling"
                        : s.status,
                    )}
                  </Badge>
                </span>
                <span className="text-muted-foreground">
                  {s.current_period_end ? f.date(s.current_period_end) : "—"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={t("admin.member.registrations")}>
        {m.registrations.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("state.none")}</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {m.registrations.map((r) => (
              <li
                key={r.occurrence_id}
                className="flex flex-wrap justify-between gap-2"
              >
                <span className="min-w-0 truncate">{r.event_title}</span>
                <span className="text-muted-foreground">
                  {f.dateTime(r.start_at)} ·{" "}
                  {vocab.label("attendance", r.attendance_status)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={t("admin.member.matches")}>
        {m.matches.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("state.none")}</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {m.matches.map((mm) => (
              <li
                key={mm.match_id}
                className="flex flex-wrap justify-between gap-2"
              >
                <span className="min-w-0 truncate">
                  {mm.other_name}{" "}
                  <span className="text-muted-foreground">
                    — {mm.event_title}
                  </span>
                </span>
                {/* Moderation sees the displayed type *and* what each side really asked for:
                    the "ami on mismatch" rule is a courtesy between members, not a secret kept
                    from whoever has to judge a report (ADR-024/080). */}
                <span className="text-muted-foreground">
                  {vocab.label("relationship", mm.displayed_type)} (
                  {mm.real_types})
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={t("admin.member.reports")}>
        <div className="flex gap-4 text-sm">
          <span>
            {t("admin.member.reportsFiled")}: <strong>{m.reports_filed}</strong>
          </span>
          <span>
            {t("admin.member.reportsAgainst")}:{" "}
            <strong className={m.reports_against > 0 ? "text-destructive" : ""}>
              {m.reports_against}
            </strong>
          </span>
        </div>
      </Section>

      {!closed && (
        <>
          <Separator />
          <div className="flex flex-wrap gap-2">
            {suspended ? (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  suspend.mutate(
                    { id: m.id, suspended: false },
                    {
                      onSuccess: () =>
                        toast.success(t("admin.member.reinstated.toast")),
                      onError: (e) => toast.error(errorMessage(e)),
                    },
                  )
                }
              >
                {t("admin.member.reinstate")}
              </Button>
            ) : (
              <ConfirmDialog
                trigger={
                  <Button size="sm" variant="outline" disabled={busy}>
                    {t("admin.member.suspend")}
                  </Button>
                }
                title={t("admin.member.suspend.title", {
                  name: m.display_name,
                })}
                description={t("admin.member.suspend.detail")}
                confirmLabel={t("admin.member.suspend")}
                destructive
                onConfirm={() =>
                  suspend.mutate(
                    { id: m.id, suspended: true },
                    {
                      onSuccess: () =>
                        toast.success(t("admin.member.suspended.toast")),
                      onError: (e) => toast.error(errorMessage(e)),
                    },
                  )
                }
              />
            )}
            <ConfirmDialog
              trigger={
                <Button size="sm" variant="destructive" disabled={busy}>
                  {t("admin.member.delete")}
                </Button>
              }
              title={t("admin.member.delete.title", { name: m.display_name })}
              description={t("admin.member.delete.detail")}
              confirmLabel={t("admin.member.delete")}
              destructive
              onConfirm={() =>
                del.mutate(m.id, {
                  onSuccess: () => {
                    toast.success(t("admin.member.deleted.toast"));
                    onDeleted();
                  },
                  onError: (e) => toast.error(errorMessage(e)),
                })
              }
            />
          </div>
        </>
      )}
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-1.5">
      <h3 className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
        {title}
      </h3>
      {children}
    </section>
  );
}
