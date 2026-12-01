// Porte B partner tracking code (ADR-093): the `?ref=` of a partner's shared link is kept for the
// whole browsing session and sent with the purchase (then carried to the account server-side).

const KEY = "newhere-partner-ref";

/** Read `?ref=` from the URL (remembering it), else the one remembered this session. */
export function partnerRef(
  search: string = window.location.search,
): string | null {
  const fromUrl = new URLSearchParams(search).get("ref")?.trim();
  try {
    if (fromUrl) {
      sessionStorage.setItem(KEY, fromUrl);
      return fromUrl;
    }
    return sessionStorage.getItem(KEY);
  } catch {
    return fromUrl || null;
  }
}

// The guest form survives a refused/cancelled Stripe payment (B-2): parked before the redirect.
const FORM_KEY = "newhere-guest-form";

export interface GuestForm {
  occurrenceId: string;
  name: string;
  email: string;
  match_opt_in: boolean;
}

export function parkGuestForm(form: GuestForm): void {
  try {
    sessionStorage.setItem(FORM_KEY, JSON.stringify(form));
  } catch {
    // ignore
  }
}

export function parkedGuestForm(): GuestForm | null {
  try {
    const raw = sessionStorage.getItem(FORM_KEY);
    return raw ? (JSON.parse(raw) as GuestForm) : null;
  } catch {
    return null;
  }
}
