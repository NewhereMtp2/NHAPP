import { Badge } from "@/components/ui/badge";
import { useTranslation } from "@/i18n";

export const PARTNER_STATUSES = [
  "to_invite",
  "invited",
  "active",
  "suspended",
  "archived",
] as const;
export type PartnerStatus = (typeof PARTNER_STATUSES)[number];

const VARIANT: Record<
  PartnerStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  to_invite: "outline",
  invited: "outline",
  active: "secondary",
  suspended: "destructive",
  archived: "outline",
};

export function PartnerStatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  const s = (PARTNER_STATUSES as readonly string[]).includes(status)
    ? (status as PartnerStatus)
    : "active";
  return (
    <Badge
      variant={VARIANT[s]}
      className="font-normal"
      data-testid="partner-status"
    >
      {t(`admin.partners.status.${s}`)}
    </Badge>
  );
}
