import { Globe, Instagram, Linkedin, MapPin } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { UserAvatar } from "@/components/ui/user-avatar";
import { LANGUAGE_LABELS } from "@/lib/constants";
import { googleMapsUrl } from "@/lib/maps";

interface PublisherHeaderProps {
  name: string;
  eyebrow?: string;
  logoUrl?: string | null;
  description?: string | null;
  address?: string | null;
  websiteUrl?: string | null;
  instagram?: string | null;
  facebook?: string | null;
  linkedin?: string | null;
  languages?: string[];
  isBrand?: boolean;
}

// Profile header for a publisher (partner or the NewHere brand): logo, name, description,
// address + social links.
export function PublisherHeader(p: PublisherHeaderProps) {
  const socials = [
    p.websiteUrl && { icon: Globe, href: p.websiteUrl, label: "Site web" },
    p.instagram && {
      icon: Instagram,
      href: toUrl(p.instagram, "https://instagram.com/"),
      label: "Instagram",
    },
    p.facebook && {
      icon: Globe,
      href: toUrl(p.facebook, "https://facebook.com/"),
      label: "Facebook",
    },
    p.linkedin && {
      icon: Linkedin,
      href: toUrl(p.linkedin, "https://linkedin.com/"),
      label: "LinkedIn",
    },
  ].filter(Boolean) as { icon: typeof Globe; href: string; label: string }[];

  return (
    <Card className="space-y-3 p-5 shadow-sm">
      <div className="flex items-center gap-4">
        <UserAvatar name={p.name} src={p.logoUrl} className="size-16" />
        <div className="min-w-0">
          {p.eyebrow && (
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              {p.eyebrow}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-serif text-3xl leading-none">{p.name}</h1>
            {p.isBrand && (
              <Badge className="border-transparent bg-brand/15 text-brand-ink">
                NewHere
              </Badge>
            )}
          </div>
        </div>
      </div>

      {p.description && (
        <p className="whitespace-pre-line text-sm text-foreground/90">
          {p.description}
        </p>
      )}

      {p.languages && p.languages.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Langues parlées :{" "}
          {p.languages.map((l) => LANGUAGE_LABELS[l] ?? l).join(", ")}
        </p>
      )}

      {p.address && (
        <a
          href={googleMapsUrl(p.address)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-sm text-brand-ink underline-offset-4 hover:underline"
        >
          <MapPin className="size-4" />
          {p.address}
        </a>
      )}

      {socials.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {socials.map((s) => (
            <a
              key={s.label}
              href={s.href}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs hover:bg-secondary"
            >
              <s.icon className="size-3.5" />
              {s.label}
            </a>
          ))}
        </div>
      )}
    </Card>
  );
}

// Bare handle (@x) or partial URL → a usable link.
function toUrl(value: string, base: string): string {
  if (/^https?:\/\//.test(value)) return value;
  return base + value.replace(/^@/, "");
}
