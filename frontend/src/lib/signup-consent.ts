// Sign-up consent (ADR-092): « J'ai 18 ans ou plus » + CGU/privacy, ticked on the sign-up screen.
// The account itself is only created by POST /auth/sync, which happens after a round-trip through
// GoTrue (magic link, code or Google redirect). The consent is parked here meanwhile and sent with
// the first sync; if it is missing (link opened on another device), the server answers
// `adult_confirmation_required` and the app asks again (ConsentForm).

const KEY = "newhere-signup-consent";

export interface SignupConsent {
  adult_confirmed: boolean;
  terms_accepted: boolean;
  locale?: string;
  // Porte B (ADR-093): where a guest buyer activated their space. The boxes then stay false —
  // the server counts the 18+ + CGV ticked at the purchase.
  activation_step?: "B-3" | "M4" | "M5" | "B-5" | "B-6";
}

export function rememberConsent(consent: SignupConsent): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(consent));
  } catch {
    // Private mode: the server will ask again, nothing is lost.
  }
}

export function pendingConsent(): SignupConsent | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as SignupConsent) : null;
  } catch {
    return null;
  }
}

export function clearConsent(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}

// After a porte B activation the member answers Q1 + Q5 only (B-4); the landing screen — code
// typed on /activate, or the magic link on /auth/callback — reads this to pick the short flow.
const ACTIVATION_KEY = "newhere-guest-activation";
export const ACTIVATION_QUESTIONS = "arrival_month,priority_needs";

export function rememberActivation(
  step: NonNullable<SignupConsent["activation_step"]>,
  locale: string,
): void {
  rememberConsent({
    adult_confirmed: false,
    terms_accepted: false,
    locale,
    activation_step: step,
  });
  try {
    localStorage.setItem(ACTIVATION_KEY, step);
  } catch {
    // ignore
  }
}

/** Where to send a freshly signed-in member: the B-4 short onboarding after an activation. */
export function takeActivationTarget(): string | null {
  try {
    if (!localStorage.getItem(ACTIVATION_KEY)) return null;
    localStorage.removeItem(ACTIVATION_KEY);
  } catch {
    return null;
  }
  return `/app/onboarding?only=${ACTIVATION_QUESTIONS}`;
}
