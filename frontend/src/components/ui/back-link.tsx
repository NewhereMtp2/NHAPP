import { ArrowLeft } from "lucide-react";
import { Link, useNavigate } from "react-router";

import { useTranslation } from "@/i18n";

/**
 * "Back" that actually goes back.
 *
 * Every screen used to offer a hardcoded "← Découvrir" link, so leaving a detail page always
 * landed on Discover instead of wherever you came from — the finder, your bookings, a partner's
 * page (client feedback 2026-08-17, ADR-085).
 *
 * React Router tracks its position in the history stack on `history.state.idx`. When that index
 * is greater than 0 there is somewhere of ours to go back to; at 0 the entry is the first of the
 * session (a shared link, a Stripe return, a fresh tab) and going back would leave the app, so
 * `fallback` is used instead.
 */
export function BackLink({
  fallback = "/app",
  label,
  className,
}: {
  fallback?: string;
  label?: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const text = label ?? t("action.back");
  const style =
    className ??
    "inline-flex items-center gap-1.5 text-sm text-brand-ink hover:underline";

  const canGoBack =
    typeof window !== "undefined" &&
    typeof (window.history.state as { idx?: number } | null)?.idx ===
      "number" &&
    (window.history.state as { idx: number }).idx > 0;

  if (!canGoBack) {
    return (
      <Link to={fallback} className={style}>
        <ArrowLeft className="size-4" aria-hidden />
        {text}
      </Link>
    );
  }
  return (
    <button type="button" onClick={() => navigate(-1)} className={style}>
      <ArrowLeft className="size-4" aria-hidden />
      {text}
    </button>
  );
}
