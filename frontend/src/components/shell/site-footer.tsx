import { useTranslation } from "@/i18n";
import { useCurrentLegal } from "@/lib/queries";

/**
 * Terms and contact, on every surface (client feedback 2026-08-17, ADR-085).
 *
 * The app had no way at all to reach the T&Cs or to write to NewHere. URLs are configuration,
 * not literals: the corporate site owns those pages and they will move.
 */
const CGU_URL =
  import.meta.env.VITE_CGU_URL ?? "https://www.newhere.fr/cgu.html";
const TERMS_URL =
  import.meta.env.VITE_TERMS_URL ?? "https://www.newhere.fr/cgv.html";
const PRIVACY_URL =
  import.meta.env.VITE_PRIVACY_URL ??
  "https://www.newhere.fr/confidentialite.html";
const LEGAL_URL =
  import.meta.env.VITE_LEGAL_URL ??
  "https://www.newhere.fr/mentions-legales.html";
const COOKIES_URL =
  import.meta.env.VITE_COOKIES_URL ?? "https://www.newhere.fr/cookies.html";
const PARTNER_TERMS_URL =
  import.meta.env.VITE_PARTNER_TERMS_URL ??
  "https://www.newhere.fr/conditions-generales-partenaires.html";
const CONTACT_EMAIL =
  import.meta.env.VITE_CONTACT_EMAIL ?? "contact@newhere.fr";

export function SiteFooter() {
  const { t } = useTranslation();
  // The versions in force (ADR-103); the env URLs only until the first load answers.
  const current = useCurrentLegal();
  const url = (kind: string, fallback: string) =>
    current.data?.find((d) => d.kind === kind)?.url ?? fallback;
  const links = [
    { href: LEGAL_URL, label: t("footer.legal") },
    { href: url("cgu", CGU_URL), label: t("footer.cgu") },
    { href: url("cgv", TERMS_URL), label: t("footer.terms") },
    { href: url("privacy", PRIVACY_URL), label: t("footer.privacy") },
    { href: COOKIES_URL, label: t("footer.cookies") },
    { href: PARTNER_TERMS_URL, label: t("footer.partnerTerms") },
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
