import { useTranslation } from "@/i18n";
import { useCurrentLegal } from "@/lib/queries";

/**
 * Terms and contact, on every surface (client feedback 2026-08-17, ADR-085).
 *
 * The app had no way at all to reach the T&Cs or to write to NewHere. URLs are configuration,
 * not literals: the corporate site owns those pages and they will move.
 */
const TERMS_URL =
  import.meta.env.VITE_TERMS_URL ?? "https://www.newhere.fr/cgv.html";
const PRIVACY_URL =
  import.meta.env.VITE_PRIVACY_URL ?? "https://newhere.fr/confidentialite";
const LEGAL_URL =
  import.meta.env.VITE_LEGAL_URL ?? "https://newhere.fr/mentions-legales";
const CONTACT_EMAIL =
  import.meta.env.VITE_CONTACT_EMAIL ?? "contact@newhere.fr";

export function SiteFooter() {
  const { t } = useTranslation();
  // The versions in force (ADR-103); the env URLs only until the first load answers.
  const current = useCurrentLegal();
  const url = (kind: string, fallback: string) =>
    current.data?.find((d) => d.kind === kind)?.url ?? fallback;
  const links = [
    { href: url("cgu", TERMS_URL), label: t("footer.terms") },
    { href: url("privacy", PRIVACY_URL), label: t("footer.privacy") },
    { href: LEGAL_URL, label: t("footer.legal") },
    { href: `mailto:${CONTACT_EMAIL}`, label: t("footer.contact") },
  ];

  return (
    <footer className="border-t bg-secondary/30">
      <div className="container flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4 text-xs text-muted-foreground">
        <p>{t("footer.entity")}</p>
        <nav className="flex flex-wrap gap-x-4 gap-y-1">
          {links.map((l) => (
            <a
              key={l.label}
              href={l.href}
              target={l.href.startsWith("mailto:") ? undefined : "_blank"}
              rel="noreferrer"
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              {l.label}
            </a>
          ))}
        </nav>
      </div>
    </footer>
  );
}
