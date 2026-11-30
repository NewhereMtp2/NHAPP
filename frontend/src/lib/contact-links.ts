// Turning a revealed match contact (ADR-024) into something tappable.
//
// Deliberately https:// universal links rather than custom schemes (whatsapp://, tg://): the OS
// hands an https link to the installed app when there is one and falls back to the web version
// otherwise, which is exactly the "native or web depending on the phone" behaviour we want — and
// it degrades gracefully on desktop, where a custom scheme would just fail silently.

export type ContactChannel =
  | "phone"
  | "whatsapp"
  | "telegram"
  | "instagram"
  | "email";

/** Digits only, dropping spaces, dots, dashes and parentheses. wa.me wants no "+" either. */
function digits(value: string): string {
  return value.replace(/\D/g, "");
}

/** Strip a leading @ or a full profile URL, leaving the bare handle. */
function handle(value: string): string {
  return value
    .trim()
    .replace(/^https?:\/\/(www\.)?(instagram\.com|t\.me)\//i, "")
    .replace(/^@/, "")
    .replace(/\/+$/, "");
}

export interface ContactAction {
  href: string;
  /**
   * What tapping does, for the caller to translate: "call" (phone), "write" (email) or "open"
   * (a messaging app). The label itself is not built here — this module is pure and has no
   * locale (ADR-083).
   */
  kind: "call" | "write" | "open";
  /** Proper-noun channel name to interpolate into the label ("WhatsApp", "Telegram"…). */
  channel: string;
}

/** Where to send someone who taps this contact, or null when the value can't produce a link. */
export function contactAction(
  channel: ContactChannel,
  value: string,
): ContactAction | null {
  const raw = value.trim();
  if (!raw) return null;
  switch (channel) {
    case "phone":
      return digits(raw)
        ? { href: `tel:${raw.replace(/\s/g, "")}`, kind: "call", channel: "" }
        : null;
    case "email":
      return { href: `mailto:${raw}`, kind: "write", channel: "" };
    case "whatsapp": {
      const d = digits(raw);
      return d
        ? { href: `https://wa.me/${d}`, kind: "open", channel: "WhatsApp" }
        : null;
    }
    case "telegram": {
      const h = handle(raw);
      if (!h) return null;
      // A Telegram contact is either a @username or a phone number; the latter needs the +.
      const isPhone = /^\+?\d[\d\s.-]*$/.test(h);
      return {
        href: `https://t.me/${isPhone ? `+${digits(h)}` : h}`,
        kind: "open",
        channel: "Telegram",
      };
    }
    case "instagram": {
      const h = handle(raw);
      return h
        ? {
            href: `https://instagram.com/${h}`,
            kind: "open",
            channel: "Instagram",
          }
        : null;
    }
  }
}
