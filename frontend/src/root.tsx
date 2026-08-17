import { QueryClientProvider } from "@tanstack/react-query";
import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  isRouteErrorResponse,
} from "react-router";
import type { Route } from "./+types/root";

import { LocaleSync } from "@/components/i18n/locale-sync";
import { BrandSplash } from "@/components/shell/brand-splash";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { I18nProvider, translate } from "@/i18n";
import { standaloneLocale } from "@/i18n/standalone";
import { errorMessage } from "@/lib/errors";
import { queryClient } from "@/lib/query-client";
import { AuthProvider } from "@/providers/auth";
// Self-hosted brand fonts (ADR-063) — never the Google Fonts CDN (GDPR, no third-party request).
// Instrument Serif = display headings; DM Sans = body; JetBrains Mono = kickers/labels.
import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/500.css";
import "@fontsource/dm-sans/600.css";
import "@fontsource/dm-sans/700.css";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "./app.css";

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    // The document is emitted at build time, so this is only the initial value; <I18nProvider>
    // rewrites `documentElement.lang` from the user's locale as soon as it mounts (ADR-083).
    <html lang="fr">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>NewHere</title>
        <Meta />
        <Links />
      </head>
      <body className="min-h-screen bg-background text-foreground antialiased">
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={200}>
          <AuthProvider>
            <LocaleSync />
            <Outlet />
            <Toaster />
          </AuthProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </I18nProvider>
  );
}

/**
 * Shown while the router hydrates or a lazy route chunk loads.
 *
 * React Router warns when this is missing and falls back to a blank document — which on a phone
 * over 4G reads as a crash, not as loading (client audit 2026-08-17).
 */
export function HydrateFallback() {
  return <BrandSplash />;
}

/**
 * Errors render uniformly; API Problem Details (application/problem+json) surface here.
 *
 * This sits *outside* `<I18nProvider>` (it replaces the whole tree), so it resolves messages
 * against the stored locale directly rather than through the hook.
 */
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const locale = standaloneLocale();
  const notFound = isRouteErrorResponse(error) && error.status === 404;

  let title = translate(locale, "state.error");
  let detail = translate(locale, "error.retryLater");
  if (notFound) {
    title = translate(locale, "notFound.title");
    detail = translate(locale, "notFound.detail");
  } else if (isRouteErrorResponse(error)) {
    title = `${error.status} ${error.statusText}`;
    detail = typeof error.data === "string" ? error.data : detail;
  } else if (error instanceof Error) {
    detail = errorMessage(error); // typed message for ApiError, else error.message
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
      <img
        src="/logo-newhere.png"
        alt="NewHere"
        className="h-10 w-auto"
        width={132}
        height={40}
      />
      <h1 className="font-serif text-2xl leading-tight">{title}</h1>
      <p className="text-muted-foreground">{detail}</p>
      {/* A plain anchor, not <Link>: the router is the thing that just failed. */}
      <a
        href="/app"
        className="mt-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
      >
        {translate(locale, "notFound.home")}
      </a>
    </main>
  );
}
