import { useEffect, useState } from "react";
import { Navigate } from "react-router";

import { AuthCard } from "@/components/home/auth-card";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { SiteFooter } from "@/components/shell/site-footer";
import { useTranslation } from "@/i18n";
import { track } from "@/lib/analytics";
import { homeTarget } from "@/lib/nav";
import { useAuth } from "@/providers/auth";

const BENEFITS = [
  ["home.settle.title", "home.settle.text"],
  ["home.meet.title", "home.meet.text"],
  ["home.explore.title", "home.explore.text"],
] as const;

// Home page (ADR-112): photo banner, what New Here offers, and the account card (sign-up first).
// Phone: banner, pitch, card, benefits. From `lg`, the card overlaps the banner on the left.
// The language picked here is written to the account created from this page.
export default function Home() {
  const { t, locale } = useTranslation();
  const { roles, loading } = useAuth();
  // The card is finishing a sign-up (saving the password): it navigates itself.
  const [hold, setHold] = useState(false);
  const authed = roles.length > 0 && !roles.includes("anonymous");

  useEffect(() => {
    if (!loading && !authed) track("home_viewed");
  }, [loading, authed]);

  // Where the visitor came from (analytics spec, ADR-094), once per visit, not on every language
  // switch.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    track("landing_viewed", {
      locale,
      source: q.get("utm_source") ?? q.get("ref") ?? "direct",
    });
    // Answers of the removed beta questionnaire may still be parked on this device.
    try {
      localStorage.removeItem("newhere-pending-beta");
    } catch {
      // Private mode: nothing was parked.
    }
  }, []);

  // Wait for the session to resolve before deciding (avoids a landing flash, then redirect).
  if (loading) return <main className="min-h-screen" aria-busy="true" />;
  // Logged in → straight to the right surface by role.
  if (authed && !hold) return <Navigate to={homeTarget(roles)} replace />;

  return (
    <div className="flex min-h-screen flex-col bg-secondary">
      <header className="bg-card">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between px-4 py-2 lg:px-12">
          <img
            src="/logo-newhere.png"
            alt="New Here"
            width={391}
            height={259}
            className="h-11 w-auto lg:h-[52px]"
          />
          <LanguageSwitcher className="h-11 rounded-full border border-input bg-card px-3 text-sm" />
        </div>
      </header>

      <div className="relative h-32 bg-brand sm:h-64 md:h-80 lg:h-[400px]">
        <picture>
          <source media="(max-width: 1023px)" srcSet="/home-meetup-sm.webp" />
          <img
            src="/home-meetup.webp"
            alt={t("home.photoAlt")}
            className="absolute inset-y-0 right-0 h-full w-full object-cover object-[50%_55%] lg:w-[min(calc(50%+200px),calc(100%-440px))]"
          />
        </picture>
      </div>

      <main className="mx-auto grid w-full max-w-[1200px] flex-1 content-start gap-5 px-4 pb-8 pt-5 lg:grid-cols-[440px_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-[72px] lg:gap-y-8 lg:px-12 lg:pb-12 lg:pt-10">
        <div className="space-y-2.5 lg:col-start-2 lg:row-start-1">
          <h1 className="text-balance font-serif text-[27px] leading-[1.12] lg:text-[46px]">
            {t("home.title")}
          </h1>
          <p className="max-w-[580px] text-base text-muted-foreground lg:text-[17px]">
            {t("home.sub")}
          </p>
        </div>
        <div className="w-full max-w-[560px] justify-self-center lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:-mt-[392px]">
          <AuthCard onHold={setHold} />
        </div>
        <section
          aria-label={t("home.benefits")}
          className="grid gap-5 lg:col-start-2 lg:row-start-2 lg:grid-cols-3 lg:content-start lg:gap-7"
        >
          {BENEFITS.map(([title, text]) => (
            <div
              key={title}
              className="space-y-1.5 border-t-4 border-coral pt-3"
            >
              <h2 className="text-base font-bold">{t(title)}</h2>
              <p className="text-sm text-muted-foreground">{t(text)}</p>
            </div>
          ))}
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
