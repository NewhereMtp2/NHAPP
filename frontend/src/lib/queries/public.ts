import { useMutation } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";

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

// Anonymous paid checkout (ADR-017): create the order, then complete it (stub flow via
// /dev/stripe/complete). In real Stripe mode the buyer is redirected to the hosted Checkout.
export function usePublicCheckout() {
  return useMutation({
    mutationFn: async ({
      occurrenceId,
      name,
      email,
      match_opt_in,
    }: PublicRegisterInput) => {
      const order = await apiFetch<{ order_id: string }>(
        `/public/occurrences/${occurrenceId}/checkout`,
        {
          method: "POST",
          body: JSON.stringify({ name, email, match_opt_in }),
        },
      );
      await apiFetch("/dev/stripe/complete", {
        method: "POST",
        body: JSON.stringify({ kind: "order", id: order.order_id }),
      });
    },
  });
}
