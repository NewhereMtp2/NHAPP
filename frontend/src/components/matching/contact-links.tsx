import { Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useTranslation, type TFunction } from "@/i18n";
import {
  contactAction,
  type ContactAction,
  type ContactChannel,
} from "@/lib/contact-links";
import type { MatchContact } from "@/lib/queries";

// Channel names are proper nouns, so only "phone" and "email" need translating.
const LABEL_KEY = {
  phone: "field.phone",
  whatsapp: null,
  telegram: null,
  instagram: null,
  email: "field.email",
} as const;
// Display order of the channels.
const ORDER: ContactChannel[] = [
  "phone",
  "whatsapp",
  "telegram",
  "instagram",
  "email",
];

/** "Appeler" / "Écrire un email" / "Ouvrir WhatsApp" — built here, since the link module is pure. */
function actionLabel(t: TFunction, action: ContactAction): string {
  if (action.kind === "call") return t("contact.call");
  if (action.kind === "write") return t("contact.write");
  return t("contact.open", { channel: action.channel });
}

// Contact channels revealed by a match (ADR-024). Each row shows the value with two actions:
// copy (with a toast confirming it) and open, which hands the OS an https:// universal link so
// the native app takes over when installed and the web version answers otherwise.
export function ContactLinks({ contact }: { contact: MatchContact }) {
  const { t } = useTranslation();
  const entries = ORDER.filter((k) => contact[k]).map((k) => {
    const value = contact[k] as string;
    const key = LABEL_KEY[k];
    const label = key ? t(key) : k.charAt(0).toUpperCase() + k.slice(1);
    return { key: k, label, value, action: contactAction(k, value) };
  });

  if (entries.length === 0)
    return <p className="text-xs text-muted-foreground">{t("contact.none")}</p>;

  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t("contact.copied", { channel: label }));
    } catch {
      // Clipboard unavailable (insecure context / permission denied) — say so rather than
      // pretending it worked; the value stays visible and selectable either way.
      toast.error(t("contact.copyFailed", { channel: label, value }));
    }
  }

  return (
    <div className="space-y-1.5">
      {entries.map((e) => (
        <div
          key={e.key}
          className="flex flex-wrap items-center gap-2 rounded-md bg-secondary/60 px-2.5 py-1.5 text-sm"
        >
          <span className="text-xs text-muted-foreground">{e.label}</span>
          <span className="mr-auto font-medium">{e.value}</span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label={t("contact.copy", { channel: e.label })}
            onClick={() => void copy(e.label, e.value)}
          >
            <Copy className="size-3.5" />
          </Button>
          {e.action && (
            <Button asChild size="sm" variant="outline">
              <a
                href={e.action.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={actionLabel(t, e.action)}
              >
                {actionLabel(t, e.action)}
                <ExternalLink className="ml-1.5 size-3.5" />
              </a>
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}
