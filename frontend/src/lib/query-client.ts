import { QueryClient } from "@tanstack/react-query";

import { ApiError } from "@/lib/api";

// Server-state cache (ADR-044). Dedups concurrent fetches by key (also collapses the dev
// StrictMode double-fetch to one request), serves stale-while-revalidate, and lets mutations
// invalidate precise keys. Never retry 4xx (a 402 gate / 401 / 404 isn't transient).
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (count, error) =>
        !(error instanceof ApiError && error.problem.status < 500) && count < 2,
    },
  },
});
