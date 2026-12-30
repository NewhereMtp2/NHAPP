import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useSyncExternalStore } from "react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Role } from "@/providers/auth";

vi.mock("@/lib/api", () => ({ apiFetch: vi.fn(async () => []) }));

const auth = vi.hoisted(() => ({
  roles: ["anonymous"] as string[],
  calls: [] as string[],
  signInError: null as string | null,
  listeners: new Set<() => void>(),
  setRoles(next: string[]) {
    this.roles = next;
    this.listeners.forEach((l) => l());
  },
}));

// Re-renders its readers when the roles change, like the real context.
function useRoles(): Role[] {
  return useSyncExternalStore(
    (l) => {
      auth.listeners.add(l);
      return () => auth.listeners.delete(l);
    },
    () => auth.roles,
  ) as Role[];
}

vi.mock("@/providers/auth", () => ({
  useAuth: () => ({
    roles: useRoles(),
    loading: false,
    consentRequired: false,
    signIn: async () => {
      auth.calls.push("signIn");
      if (!auth.signInError) auth.setRoles(["user"]);
      return { error: auth.signInError };
    },
    signUp: async () => {
      auth.calls.push("signUp");
      return { error: null };
    },
    refreshRoles: async () => {
      auth.calls.push("refreshRoles");
      return auth.roles;
    },
    requestEmailCode: async (email: string) => {
      auth.calls.push(`code:${email}`);
      return { error: null };
    },
    verifyEmailCode: async () => {
      auth.calls.push("verify");
      auth.setRoles(["user"]);
      return { error: null };
    },
    updatePassword: async () => {
      auth.calls.push("updatePassword");
      return { error: null };
    },
    signInWithGoogle: async () => ({ error: null }),
    giveConsent: async () => ["user"],
  }),
}));

import { I18nProvider } from "@/i18n";
import Home from "@/routes/home";
import JoinRoute from "@/routes/join";
import RegisterRoute from "@/routes/register";

function renderHome(path = "/") {
  const tree = () => (
    <I18nProvider>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/register" element={<RegisterRoute />} />
            <Route path="/join" element={<JoinRoute />} />
            <Route path="/app" element={<span>member-app</span>} />
            <Route path="/app/onboarding" element={<span>onboarding</span>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nProvider>
  );
  return render(tree());
}

const EMAIL = "lea@example.com";
const PASSWORD = "Montpellier#34";

describe("Home (ADR-112)", () => {
  beforeEach(() => {
    auth.roles = ["anonymous"];
    auth.calls = [];
    auth.signInError = null;
    localStorage.clear();
    localStorage.setItem("newhere.locale", "fr");
  });

  it("shows the sign-up form first and no longer mentions the Beta", () => {
    const { container } = renderHome();
    expect(
      screen.getByRole("heading", { name: "Créez votre compte gratuit" }),
    ).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/b[eê]ta/i);
  });

  it("refuses a weak password, then missing consent, before sending anything", async () => {
    const user = userEvent.setup();
    renderHome();
    await user.type(screen.getByLabelText("Email"), EMAIL);
    await user.type(screen.getByLabelText("Mot de passe"), "soleil");
    await user.click(screen.getByRole("button", { name: "Créer mon compte" }));
    expect(screen.getByRole("alert")).toHaveTextContent("une majuscule");

    await user.clear(screen.getByLabelText("Mot de passe"));
    await user.type(screen.getByLabelText("Mot de passe"), PASSWORD);
    await user.click(screen.getByRole("button", { name: "Créer mon compte" }));
    expect(screen.getByRole("alert")).toHaveTextContent("deux cases");
    expect(auth.calls).toEqual([]);
  });

  it("verifies the address by code before saving the password", async () => {
    const user = userEvent.setup();
    renderHome();
    await user.type(screen.getByLabelText("Email"), EMAIL);
    await user.type(screen.getByLabelText("Mot de passe"), PASSWORD);
    for (const box of screen.getAllByRole("checkbox")) await user.click(box);
    await user.click(screen.getByRole("button", { name: "Créer mon compte" }));
    await user.type(
      await screen.findByLabelText("Code à 6 chiffres"),
      "123456",
    );
    await user.click(screen.getByRole("button", { name: "Valider" }));

    await waitFor(() =>
      expect(screen.getByText("onboarding")).toBeInTheDocument(),
    );
    expect(auth.calls).toEqual([
      `code:${EMAIL}`,
      "verify",
      "refreshRoles",
      "updatePassword",
    ]);
    // Never a plain GoTrue signUp (autoconfirm), never a password in storage.
    expect(JSON.stringify(localStorage)).not.toContain(PASSWORD);
  });

  it("signs in with a password and explains a refusal in the user's language", async () => {
    const user = userEvent.setup();
    auth.signInError = "Invalid login credentials";
    renderHome();
    await user.click(screen.getByRole("button", { name: "Se connecter" }));
    await user.type(screen.getByLabelText("Email"), EMAIL);
    await user.type(screen.getByLabelText("Mot de passe"), "ancien");
    const submit = screen
      .getAllByRole("button", { name: "Se connecter" })
      .find((b) => b.getAttribute("type") === "submit")!;
    await user.click(submit);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Email ou mot de passe à vérifier",
    );
    auth.signInError = null;
    await user.click(submit);
    expect(await screen.findByText("member-app")).toBeInTheDocument();
  });

  it("sends a link without a password from the sign-in tab", async () => {
    const user = userEvent.setup();
    renderHome();
    await user.click(screen.getByRole("button", { name: "Se connecter" }));
    await user.click(
      screen.getByRole("button", { name: "Recevoir un lien par email" }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Saisissez votre email",
    );
    await user.type(screen.getByLabelText("Email"), EMAIL);
    await user.click(
      screen.getByRole("button", { name: "Recevoir un lien par email" }),
    );
    await act(async () => {});
    expect(auth.calls).toEqual([`code:${EMAIL}`]);
    expect(screen.getByText("Consultez votre boîte mail")).toBeInTheDocument();
  });

  it("saves the password when the link is opened in another tab", async () => {
    const user = userEvent.setup();
    renderHome();
    await user.type(screen.getByLabelText("Email"), EMAIL);
    await user.type(screen.getByLabelText("Mot de passe"), PASSWORD);
    for (const box of screen.getAllByRole("checkbox")) await user.click(box);
    await user.click(screen.getByRole("button", { name: "Créer mon compte" }));
    await screen.findByLabelText("Code à 6 chiffres");
    act(() => auth.setRoles(["user"]));
    expect(await screen.findByText("onboarding")).toBeInTheDocument();
    expect(auth.calls.filter((c) => c === "updatePassword")).toHaveLength(1);
  });

  it.each(["/register?utm_source=iframe_offers", "/join?ref=MARINA27"])(
    "%s lands on the same form, without a questionnaire",
    (path) => {
      renderHome(path);
      expect(
        screen.getByRole("heading", { name: "Créez votre compte gratuit" }),
      ).toBeInTheDocument();
      if (path.includes("ref=")) {
        expect(sessionStorage.getItem("newhere-partner-ref")).toBe("MARINA27");
      }
    },
  );
});
