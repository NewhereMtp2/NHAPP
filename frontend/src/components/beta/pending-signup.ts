import type { BetaAnswers } from "@/components/beta/beta-questionnaire";
import { PASSION_SLUGS } from "@/components/beta/beta-questionnaire";
import { apiFetch } from "@/lib/api";

// The beta questionnaire is filled before the account exists (ADR-090). With passwordless sign-up
// (ADR-092) the account appears after a round-trip — code typed here, or a magic link / Google
// redirect landing on /auth/callback — so the answers are parked in localStorage and flushed by
// whichever screen sees the account first.

const KEY = "newhere-pending-beta";

interface Pending {
  answers: BetaAnswers;
  locale: string;
}

export function parkBetaAnswers(answers: BetaAnswers, locale: string): void {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ answers, locale } satisfies Pending),
    );
  } catch {
    // Private mode: the questionnaire is lost, the account is not.
  }
}

/** Save parked answers once the account exists. Returns true when something was saved. */
export async function flushBetaAnswers(): Promise<boolean> {
  let pending: Pending | null = null;
  try {
    const raw = localStorage.getItem(KEY);
    pending = raw ? (JSON.parse(raw) as Pending) : null;
  } catch {
    pending = null;
  }
  if (!pending) return false;
  const { answers, locale } = pending;
  const known = new Set<string>(PASSION_SLUGS);
  const extra = answers.passions_other
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  await apiFetch("/profile", {
    method: "PATCH",
    body: JSON.stringify({
      locale,
      preferred_category_slugs: answers.passions.filter((p) => known.has(p)),
      ...(extra.length ? { interests: extra } : {}),
    }),
  });
  await apiFetch("/account/beta-survey", {
    method: "PUT",
    body: JSON.stringify({ answers: { ...answers, locale } }),
  });
  localStorage.removeItem(KEY);
  return true;
}
