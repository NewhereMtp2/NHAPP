import { Link } from "react-router";

import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { SiteFooter } from "@/components/shell/site-footer";

/**
 * The shell the four auth screens share: brand mark, title, and a language switcher.
 *
 * The switcher matters here specifically — this is the first (and, for someone who can't get in,
 * the only) screen a non-French speaker sees, and until now the app had no way to change language
 * before signing in.
 */
export function AuthLayout({
  title,
  wide = false,
  children,
}: {
  title: string;
  /** Wider column for long forms (the beta questionnaire, ADR-090). */
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <main
      className={
        "mx-auto flex min-h-screen flex-col justify-center gap-4 px-4 py-6 sm:px-6 " +
        (wide ? "max-w-2xl" : "max-w-sm")
      }
    >
      <div className="flex items-center justify-between">
        <Link to="/" aria-label="NewHere">
          <img
            src="/logo-newhere.png"
            alt="NewHere"
            className="h-11 w-auto"
            width={132}
            height={44}
          />
        </Link>
        <LanguageSwitcher />
      </div>
      <h1 className="font-serif text-3xl leading-tight">{title}</h1>
      {children}
      <div className="-mx-4 mt-6 sm:-mx-6">
        <SiteFooter />
      </div>
    </main>
  );
}
