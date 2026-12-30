import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

const profile = vi.hoisted(() => ({ display_name: "" }));

vi.mock("@/lib/queries", () => ({
  useOnboarding: () => ({
    isPending: false,
    data: { questions: [], answered_count: 0, next_key: "arrival_month" },
  }),
  useProfile: () => ({ isPending: false, data: profile }),
  useMe: () => ({ data: { email: "lea.martin@example.com" } }),
  useUpdateProfile: () => ({ mutate: vi.fn(), isPending: false }),
}));

import { I18nProvider } from "@/i18n";
import OnboardingRoute from "@/routes/app/onboarding";

function renderWelcome() {
  render(
    <I18nProvider>
      <MemoryRouter>
        <OnboardingRoute />
      </MemoryRouter>
    </I18nProvider>,
  );
}

describe("Onboarding welcome (ADR-112)", () => {
  beforeEach(() => localStorage.setItem("newhere.locale", "fr"));

  it("asks for the first name when the account only has the start of the email", () => {
    profile.display_name = "lea.martin";
    renderWelcome();
    expect(screen.getByRole("textbox")).toBeRequired();
    expect(screen.queryByText(/lea\.martin/)).not.toBeInTheDocument();
  });

  it("does not ask again when a real name is known", () => {
    profile.display_name = "Léa";
    renderWelcome();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });
});
