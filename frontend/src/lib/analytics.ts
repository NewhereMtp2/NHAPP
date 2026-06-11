// Product analytics abstraction (ADR-038). Vendor-neutral now (console stub),
// Mixpanel later. Separate from operational logs and Sentry.
export function track(
  event: string,
  props: Record<string, unknown> = {},
): void {
  if (import.meta.env.DEV) {
    console.debug("[track]", event, props);
  }
  // TODO(real): forward to the analytics vendor (e.g. Mixpanel).
}
