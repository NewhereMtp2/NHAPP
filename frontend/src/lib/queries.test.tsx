import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const apiFetch = vi.fn();
vi.mock("@/lib/api", () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
  ApiError: class extends Error {},
}));

import {
  useEvents,
  useInvitation,
  useMatchAccess,
  useOffers,
  useParticipants,
} from "@/lib/queries";

function wrapper() {
  // Fresh client per test; no retries so failures surface immediately.
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

describe("server-state hooks", () => {
  beforeEach(() => apiFetch.mockReset());

  it("useEvents fetches once and caches the result", async () => {
    apiFetch.mockResolvedValue([{ id: "1", slug: "e", title: "E" }]);
    const wrap = wrapper();

    const a = renderHook(() => useEvents(), { wrapper: wrap });
    await waitFor(() => expect(a.result.current.isSuccess).toBe(true));

    // A second consumer of the same key reuses the cache — no extra network call.
    renderHook(() => useEvents(), { wrapper: wrap });

    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(apiFetch).toHaveBeenCalledWith("/events?status=published");
    expect(a.result.current.data?.[0].title).toBe("E");
  });

  it("useOffers fetches the member offer list", async () => {
    apiFetch.mockResolvedValue([
      { id: "o1", title: "Promo", offer_type: "local_promotion" },
    ]);
    const a = renderHook(() => useOffers(), { wrapper: wrapper() });
    await waitFor(() => expect(a.result.current.isSuccess).toBe(true));
    expect(apiFetch).toHaveBeenCalledWith("/offers");
    expect(a.result.current.data?.[0].title).toBe("Promo");
  });

  it("useInvitation is disabled without a token", async () => {
    const a = renderHook(() => useInvitation(""), { wrapper: wrapper() });
    expect(a.result.current.fetchStatus).toBe("idle");
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("useInvitation fetches by token when present", async () => {
    apiFetch.mockResolvedValue({
      partner_name: "Acme",
      status: "pending",
      expired: false,
    });
    const a = renderHook(() => useInvitation("tok123"), { wrapper: wrapper() });
    await waitFor(() => expect(a.result.current.isSuccess).toBe(true));
    expect(apiFetch).toHaveBeenCalledWith("/partner/invitations/tok123");
    expect(a.result.current.data?.partner_name).toBe("Acme");
  });

  it("useMatchAccess is disabled without a token", () => {
    const a = renderHook(() => useMatchAccess(""), { wrapper: wrapper() });
    expect(a.result.current.fetchStatus).toBe("idle");
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("useMatchAccess fetches the scoped view by token", async () => {
    apiFetch.mockResolvedValue({
      participant_id: "me",
      display_name: "Anon",
      occurrence_id: "occ1",
      participants: [{ participant_id: "p1", display_name: "Bob" }],
    });
    const a = renderHook(() => useMatchAccess("tok42"), { wrapper: wrapper() });
    await waitFor(() => expect(a.result.current.isSuccess).toBe(true));
    expect(apiFetch).toHaveBeenCalledWith("/match/access?token=tok42");
    expect(a.result.current.data?.participants[0].display_name).toBe("Bob");
  });

  it("useParticipants only fetches when enabled (post-event panel opened)", async () => {
    const off = renderHook(() => useParticipants("occ1", false), {
      wrapper: wrapper(),
    });
    expect(off.result.current.fetchStatus).toBe("idle");
    expect(apiFetch).not.toHaveBeenCalled();

    apiFetch.mockResolvedValue([{ participant_id: "p1", display_name: "Bob" }]);
    const on = renderHook(() => useParticipants("occ1", true), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(on.result.current.isSuccess).toBe(true));
    expect(apiFetch).toHaveBeenCalledWith("/occurrences/occ1/participants");
  });
});
