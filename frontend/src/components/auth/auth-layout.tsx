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
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-6">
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
      <div className="-mx-6 mt-6">
        <SiteFooter />
      </div>
    </main>
  );
}
