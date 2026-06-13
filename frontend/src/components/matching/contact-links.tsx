import type { MatchContact } from "@/lib/queries";

// Clickable contact channels revealed by a match (ADR-024). Only filled channels render.
export function ContactLinks({ contact }: { contact: MatchContact }) {
  const handle = (v: string) => v.replace(/^@/, "");
  const digits = (v: string) => v.replace(/[^0-9]/g, "");
  const links: { label: string; href: string }[] = [];
  if (contact.phone) links.push({ label: "Tél", href: `tel:${contact.phone}` });
  if (contact.whatsapp)
    links.push({ label: "WhatsApp", href: `https://wa.me/${digits(contact.whatsapp)}` });
  if (contact.telegram)
    links.push({ label: "Telegram", href: `https://t.me/${handle(contact.telegram)}` });
  if (contact.instagram)
    links.push({
      label: "Instagram",
      href: `https://instagram.com/${handle(contact.instagram)}`,
    });
  if (contact.email) links.push({ label: "Email", href: `mailto:${contact.email}` });

  if (links.length === 0)
    return (
      <p className="text-xs text-muted-foreground">Aucune coordonnée partagée.</p>
    );
  return (
    <div className="flex flex-wrap gap-1.5">
      {links.map((l) => (
        <a
          key={l.label}
          href={l.href}
          target="_blank"
          rel="noreferrer"
          className="rounded bg-secondary px-1.5 py-0.5 text-xs text-primary underline-offset-2 hover:underline"
        >
          {l.label}
        </a>
      ))}
    </div>
  );
}
