import { Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { contactAction, type ContactChannel } from "@/lib/contact-links";
import type { MatchContact } from "@/lib/queries";

const LABELS: Record<string, string> = {
  phone: "Tél",
  whatsapp: "WhatsApp",
  telegram: "Telegram",
  instagram: "Instagram",
  email: "Email",
};
// Display order of the channels.
const ORDER: ContactChannel[] = [
  "phone",
  "whatsapp",
  "telegram",
  "instagram",
  "email",
];

// Contact channels revealed by a match (ADR-024). Each row shows the value with two actions:
// copy (with a toast confirming it) and open, which hands the OS an https:// universal link so
// the native app takes over when installed and the web version answers otherwise.
export function ContactLinks({ contact }: { contact: MatchContact }) {
  const entries = ORDER.filter((k) => contact[k]).map((k) => {
    const value = contact[k] as string;
    return { key: k, label: LABELS[k], value, action: contactAction(k, value) };
  });

  if (entries.length === 0)
    return (
      <p className="text-xs text-muted-foreground">Aucune coordonnée partagée.</p>
    );

  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success("Copié dans le presse-papier");
    } catch {
      // Clipboard unavailable (insecure context / permission denied) — say so rather than
      // pretending it worked; the value stays visible and selectable either way.
      toast.error(`Copie impossible — ${label} : ${value}`);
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
            aria-label={`Copier ${e.label}`}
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
                aria-label={e.action.label}
              >
                {e.action.label}
                <ExternalLink className="ml-1.5 size-3.5" />
              </a>
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}
