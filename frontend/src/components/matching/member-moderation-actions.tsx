import { Flag, ShieldOff } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select-field";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/i18n";
import { REPORT_REASONS } from "@/lib/constants";
import { errorMessage } from "@/lib/errors";
import { useBlockUser, useReportUser } from "@/lib/queries";
import { useVocabulary } from "@/lib/use-vocabulary";

/**
 * Block / report, from the connections list itself (ADR-079).
 *
 * Both actions used to exist only inside an event's participant list, so from "Rencontres" —
 * the one screen where someone actually wants out — there was no way to act at all.
 */
export function MemberModerationActions({
  userId,
  name,
}: {
  userId: string;
  name: string;
}) {
  const { t } = useTranslation();
  const vocab = useVocabulary();
  const block = useBlockUser();
  const report = useReportUser();
  const [reportOpen, setReportOpen] = useState(false);
  const busy = block.isPending || report.isPending;

  function doBlock() {
    block.mutate(userId, {
      onSuccess: () => toast.success(t("moderation.block.toast", { name })),
      onError: (e) => toast.error(errorMessage(e)),
    });
  }

  return (
    <div className="flex items-center gap-1">
      <ConfirmDialog
        trigger={
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            aria-label={t("moderation.block")}
          >
            <ShieldOff className="mr-1.5 size-4" />
            {t("moderation.block")}
          </Button>
        }
        title={t("moderation.block.title", { name })}
        description={t("moderation.block.detail")}
        confirmLabel={t("moderation.block")}
        destructive
        onConfirm={doBlock}
      />

      <Button
        variant="ghost"
        size="sm"
        disabled={busy}
        onClick={() => setReportOpen(true)}
      >
        <Flag className="mr-1.5 size-4" />
        {t("moderation.report")}
      </Button>

      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("moderation.report.title", { name })}</DialogTitle>
            <DialogDescription>
              {t("moderation.report.detail")}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              const alsoBlock = d.get("also_block") === "on";
              report.mutate(
                {
                  user_id: userId,
                  reason: String(d.get("reason") || "other"),
                  details: String(d.get("details") || "") || null,
                },
                {
                  onSuccess: () => {
                    toast.success(t("moderation.report.toast"));
                    setReportOpen(false);
                    // Reporting and wanting them gone are usually the same moment.
                    if (alsoBlock) doBlock();
                  },
                  onError: (err) => toast.error(errorMessage(err)),
                },
              );
            }}
          >
            <div className="space-y-1.5">
              <Label>{t("moderation.report.reason")}</Label>
              <SelectField
                name="reason"
                ariaLabel={t("moderation.report.reason")}
                defaultValue="harassment"
                className="w-full"
                options={vocab.options(REPORT_REASONS)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="report-details">
                {t("moderation.report.details")}
              </Label>
              <Textarea id="report-details" name="details" rows={3} />
            </div>
            <Label className="flex items-center gap-2 font-normal">
              <Checkbox name="also_block" defaultChecked />
              {t("moderation.report.alsoBlock")}
            </Label>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReportOpen(false)}
              >
                {t("action.cancel")}
              </Button>
              <Button type="submit" variant="destructive" disabled={busy}>
                {t("moderation.report")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
