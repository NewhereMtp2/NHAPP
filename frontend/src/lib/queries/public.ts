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
