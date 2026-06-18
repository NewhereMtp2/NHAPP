import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

type CheckoutResponse = Schemas["CheckoutResponse"];

// Stub mode returns a fake Checkout URL; real Stripe returns a hosted checkout.stripe.com URL.
const STUB_CHECKOUT_PREFIX = "https://stub.checkout.local";

/**
 * Finalize a checkout (ADR-058/066). In stub mode the API returns a stub URL → complete the
 * order/subscription locally via the dev webhook simulator. In real Stripe mode the URL is the
 * hosted Checkout → redirect the browser to it; the signed `/webhooks/stripe` then completes it.
 */
export async function completeOrRedirect(
  checkout: CheckoutResponse,
  complete: { kind: "subscription" | "order"; id: string },
): Promise<void> {
  const url = checkout.checkout_url;
  if (!url || url.startsWith(STUB_CHECKOUT_PREFIX)) {
    await apiFetch("/dev/stripe/complete", {
      method: "POST",
      body: JSON.stringify(complete),
    });
    return;
  }
  window.location.assign(url);
}
