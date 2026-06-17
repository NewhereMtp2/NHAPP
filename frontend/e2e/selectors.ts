// Central map of stable `data-testid` values (ADR-061 / CONVENTIONS.md). Keeping selectors here
// (not scattered in tests) means a UI refactor updates one place, and scenarios stay business-level.
//
// Convention: `domaine-element`. Add the matching `data-testid="..."` to the component as you build
// it (during the design-system work) — retrofitting later is the expensive part. Until a screen has
// its testids, tests may fall back to getByRole/getByText, but prefer adding the testid.
export const testIds = {
  // Auth / shell
  appRoot: "app-root",
  signOut: "sign-out",
  accountMenu: "account-menu",
  surfaceNav: "surface-nav",
  surfaceNavMobile: "surface-nav-mobile",
  // Subscription gate (ADR-016)
  subscribeMonthly: "subscribe-monthly",
  subscribeSemiannual: "subscribe-semiannual",
  // Events
  eventCard: "event-card",
  eventRegister: "event-register",
  eventBuyTicket: "event-buy-ticket",
  // Matching (ADR-024)
  matchPanelToggle: "match-panel-toggle",
  matchIntentFriend: "match-intent-friend",
  matchIntentPro: "match-intent-pro",
  matchIntentRomantic: "match-intent-romantic",
  matchContact: "match-contact",
  // Offers
  offerRedeem: "offer-redeem",
} as const;

export type TestId = (typeof testIds)[keyof typeof testIds];
