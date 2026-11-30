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
