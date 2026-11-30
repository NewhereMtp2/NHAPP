import { Globe, Instagram, Linkedin, Mail, MapPin, Phone } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { UserAvatar } from "@/components/ui/user-avatar";
import { useTranslation } from "@/i18n";
import { googleMapsUrl } from "@/lib/maps";
import { useVocabulary } from "@/lib/use-vocabulary";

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
  keywords?: string[];
  terms?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  isBrand?: boolean;
}

// Profile header for a publisher (partner or the NewHere brand): logo, name, description,
// address, how to reach them, and social links.
export function PublisherHeader(p: PublisherHeaderProps) {
  const { t } = useTranslation();
  const vocab = useVocabulary();

  const socials = [
    p.websiteUrl && {
      icon: Globe,
      href: p.websiteUrl,
      label: t("publisher.website"),
    },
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

      {p.keywords && p.keywords.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {p.keywords.map((kw) => (
            <Badge key={kw} variant="secondary" className="font-normal">
              {kw}
            </Badge>
          ))}
        </div>
      )}

      {p.languages && p.languages.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {t("publisher.speaks", {
            languages: p.languages
              .map((l) => vocab.label("lang", l))
              .join(", "),
          })}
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

      {/* Members had no way to ask an organizer a question about an event — the only addresses
          on file were the team's private account emails (client feedback 2026-08-17). */}
      {(p.contactEmail || p.contactPhone) && (
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
            {t("publisher.contact")}
          </span>
          {p.contactEmail && (
            <a
              href={`mailto:${p.contactEmail}`}
              className="inline-flex items-center gap-1.5 text-sm text-brand-ink underline-offset-4 hover:underline"
            >
              <Mail className="size-4" />
              {p.contactEmail}
            </a>
          )}
          {p.contactPhone && (
            <a
              href={`tel:${p.contactPhone.replace(/\s/g, "")}`}
              className="inline-flex items-center gap-1.5 text-sm text-brand-ink underline-offset-4 hover:underline"
            >
              <Phone className="size-4" />
              {p.contactPhone}
            </a>
          )}
        </div>
      )}

      {p.terms && (
        <details className="text-sm">
          <summary className="cursor-pointer text-brand-ink underline underline-offset-4">
            {t("publisher.termsRead")}
          </summary>
          <p className="mt-2 whitespace-pre-line rounded-md bg-secondary/50 p-3 text-xs text-muted-foreground">
            {p.terms}
          </p>
        </details>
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
