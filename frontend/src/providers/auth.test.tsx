import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Capture the onAuthStateChange callback so the test can emit auth events deterministically,
// and count POST /auth/sync calls.
let emit:
  | ((event: string, session: { access_token: string } | null) => void)
  | null = null;
const syncCalls = { n: 0 };

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    onAuthStateChange: (cb: typeof emit) => {
      emit = cb;
      return { data: { subscription: { unsubscribe: () => {} } } };
    },
    getSession: async () => ({ data: { session: null } }),
    signInWithPassword: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut: async () => {},
  },
  currentAccessToken: async () => null,
}));

vi.mock("@/lib/api", () => ({
  apiFetch: vi.fn(async (path: string) => {
    if (path === "/auth/sync") {
      syncCalls.n += 1;
      return { roles: ["user"] };
    }
    return {};
  }),
}));

import { AuthProvider, useAuth } from "@/providers/auth";

function Probe() {
  const { roles, loading } = useAuth();
  return <div>{loading ? "loading" : roles.join(",")}</div>;
}

describe("AuthProvider", () => {
  beforeEach(() => {
    syncCalls.n = 0;
    emit = null;
  });

  it("syncs only once for repeated events with the same session token", async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    // Supabase emits INITIAL_SESSION on subscribe, often followed by SIGNED_IN — same token.
    await act(async () => {
      emit?.("INITIAL_SESSION", { access_token: "tok-1" });
      emit?.("SIGNED_IN", { access_token: "tok-1" });
    });
    await waitFor(() => expect(screen.getByText("user")).toBeInTheDocument());
    expect(syncCalls.n).toBe(1);
  });

  it("re-syncs when the session token changes", async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await act(async () => {
      emit?.("INITIAL_SESSION", { access_token: "tok-1" });
    });
    await waitFor(() => expect(screen.getByText("user")).toBeInTheDocument());
    await act(async () => {
      emit?.("SIGNED_IN", { access_token: "tok-2" });
    });
    await waitFor(() => expect(syncCalls.n).toBe(2));
  });
});
