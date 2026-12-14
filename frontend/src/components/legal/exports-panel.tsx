import { Download } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { type TranslationKey, useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import { useExport } from "@/lib/queries";

const ADMIN = [
  "members",
  "partners",
  "events",
  "participants",
  "orders",
  "offers",
  "redemptions",
];
const PARTNER = ["events", "participants", "offers", "redemptions"];

// CSV / PDF exports (ADR-103). Admin: everything in their cities; partner: their own data.
export function ExportsPanel({ partnerId }: { partnerId?: string }) {
  const { t } = useTranslation();
  const run = useExport();
  const datasets = partnerId ? PARTNER : ADMIN;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-serif text-3xl">{t("exports.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("exports.lead")}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {datasets.map((dataset) => (
          <Card
            key={dataset}
            className="flex items-center justify-between gap-3 p-4"
          >
            <span className="font-semibold">
              {t(`exports.dataset.${dataset}` as TranslationKey)}
            </span>
            <span className="flex gap-2">
              {(["csv", "pdf"] as const).map((format) => (
                <Button
                  key={format}
                  size="sm"
                  variant="outline"
                  disabled={run.isPending}
                  onClick={() =>
                    run.mutate(
                      { dataset, format, partnerId },
                      { onError: (err) => toast.error(errorMessage(err)) },
                    )
                  }
                >
                  <Download className="size-4" />
                  {format.toUpperCase()}
                </Button>
              ))}
            </span>
          </Card>
        ))}
      </div>
    </div>
  );
}
