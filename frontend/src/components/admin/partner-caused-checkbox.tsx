import { Checkbox } from "@/components/ui/checkbox";
import { useTranslation } from "@/i18n";

// Admin refund / date-cancel dialogs: "the partner asked for it" → on a partner sale NewHere
// keeps its commission and payment fee, the partner bears them (ADR-107).
export function PartnerCausedCheckbox({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <label className="mt-3 flex items-start gap-2 text-sm text-foreground">
      <Checkbox
        checked={checked}
        onCheckedChange={(v) => onChange(v === true)}
        className="mt-0.5"
      />
      <span>
        <span className="font-medium">{t("admin.partnerCaused.label")}</span>
        <span className="block text-xs text-muted-foreground">
          {t("admin.partnerCaused.hint")}
        </span>
      </span>
    </label>
  );
}
