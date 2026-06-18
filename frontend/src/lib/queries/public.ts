import { useMutation } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

import { completeOrRedirect } from "./checkout";

export interface PublicRegisterInput {
  occurrenceId: string;
  name: string;
  email: string;
  match_opt_in: boolean;
}

export function usePublicRegister() {
  // Anonymous iframe registration (ADR-017): no cached list to invalidate.
  return useMutation({
    mutationFn: ({
      occurrenceId,
      name,
      email,
      match_opt_in,
    }: PublicRegisterInput) =>
      apiFetch(`/public/occurrences/${occurrenceId}/register`, {
        method: "POST",
        body: JSON.stringify({ name, email, match_opt_in }),
      }),
  });
}

// Anonymous paid checkout (ADR-017): create the order, then either complete it locally (stub) or
// redirect the buyer to the hosted Stripe Checkout (real mode) — see completeOrRedirect (ADR-058/066).
export function usePublicCheckout() {
  return useMutation({
    mutationFn: async ({
      occurrenceId,
      name,
      email,
      match_opt_in,
    }: PublicRegisterInput) => {
      const checkout = await apiFetch<Schemas["CheckoutResponse"]>(
        `/public/occurrences/${occurrenceId}/checkout`,
        {
          method: "POST",
          body: JSON.stringify({ name, email, match_opt_in }),
        },
      );
      await completeOrRedirect(checkout, {
        kind: "order",
        id: String(checkout.order_id),
      });
    },
  });
}
