import { useState } from "react";
import { Check, Copy } from "lucide-react";

import type { MatchContact } from "@/lib/queries";

const LABELS: Record<string, string> = {
  phone: "Tél",
  whatsapp: "WhatsApp",
  telegram: "Telegram",
  instagram: "Instagram",
  email: "Email",
};
// Display order of the channels.
const ORDER = ["phone", "whatsapp", "telegram", "instagram", "email"] as const;

// Contact channels revealed by a match (ADR-024): each chip shows the actual value and copies it to
// the clipboard on click (with a transient ✓). Only filled channels render.
export function ContactLinks({ contact }: { contact: MatchContact }) {
  const [copied, setCopied] = useState<string | null>(null);
  const entries = ORDER.filter((k) => contact[k]).map((k) => ({
    key: k,
    label: LABELS[k],
    value: contact[k] as string,
  }));

  if (entries.length === 0)
    return (
      <p className="text-xs text-muted-foreground">Aucune coordonnée partagée.</p>
    );

  async function copy(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1500);
    } catch {
      // Clipboard unavailable (insecure context / denied) — no-op; the value stays visible.
    }
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {entries.map((e) => (
        <button
          key={e.key}
          type="button"
          onClick={() => copy(e.key, e.value)}
          title={`Copier ${e.label}`}
          className="inline-flex items-center gap-1.5 rounded bg-secondary px-2 py-1 text-xs hover:bg-secondary/80"
        >
          <span className="text-muted-foreground">{e.label}</span>
          <span className="font-medium">{e.value}</span>
          {copied === e.key ? (
            <Check className="size-3 text-success" />
          ) : (
            <Copy className="size-3 text-muted-foreground" />
          )}
        </button>
      ))}
    </div>
  );
}
