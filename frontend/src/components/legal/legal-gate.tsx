import { ExternalLink } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import { useAcceptLegal, useMe } from "@/lib/queries";

// A new CGU/CGV version flagged « à réaccepter » (ADR-103) blocks the app until the member
// accepts it. Not dismissible: the acceptance is the point.
export function LegalGate() {
  const { t } = useTranslation();
  const me = useMe();
  const accept = useAcceptLegal();
  const pending = me.data?.pending_legal ?? [];
  if (pending.length === 0) return null;
  return (
    <Dialog open>
      <DialogContent
        className="max-w-md [&>button]:hidden"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{t("legal.gate.title")}</DialogTitle>
          <DialogDescription>{t("legal.gate.lead")}</DialogDescription>
        </DialogHeader>
        <ul className="space-y-3">
          {pending.map((d) => (
            <li key={d.id} className="rounded-lg border p-3 text-sm">
              <p className="font-semibold">
                {t("legal.gate.version", {
                  title: d.title,
                  version: d.version,
                })}
              </p>
              {d.summary && (
                <p className="mt-1 text-muted-foreground">{d.summary}</p>
              )}
              <a
                href={d.url}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
              >
                {t("legal.gate.read")}
                <ExternalLink className="size-3.5" />
              </a>
            </li>
          ))}
        </ul>
        <Button
          disabled={accept.isPending}
          onClick={() =>
            accept.mutate(
              pending.map((d) => d.id),
              { onError: (err) => toast.error(errorMessage(err)) },
            )
          }
        >
          {t("legal.gate.accept")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
