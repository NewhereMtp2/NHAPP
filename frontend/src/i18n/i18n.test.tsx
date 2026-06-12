import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { I18nProvider, useTranslation } from "@/i18n";

function Probe() {
  const { t, setLocale } = useTranslation();
  return (
    <div>
      <span data-testid="tagline">{t("home.enter")}</span>
      <button onClick={() => setLocale("es")}>es</button>
    </div>
  );
}

describe("i18n", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("defaults to French and switches locale", () => {
    render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    );
    expect(screen.getByTestId("tagline").textContent).toBe("Entrer dans l'app");
    act(() => {
      screen.getByText("es").click();
    });
    expect(screen.getByTestId("tagline").textContent).toBe("Entrar en la app");
  });

  it("translates the app header labels in fr/en/es", () => {
    function Header() {
      const { t, setLocale } = useTranslation();
      return (
        <div>
          <span data-testid="partner">{t("nav.partner")}</span>
          <span data-testid="admin">{t("nav.admin")}</span>
          <span data-testid="signout">{t("nav.signout")}</span>
          <button onClick={() => setLocale("en")}>en</button>
          <button onClick={() => setLocale("es")}>es</button>
        </div>
      );
    }
    render(
      <I18nProvider>
        <Header />
      </I18nProvider>,
    );
    // fr (default)
    expect(screen.getByTestId("partner").textContent).toBe("Partenaire");
    expect(screen.getByTestId("signout").textContent).toBe("Se déconnecter");
    // en
    act(() => screen.getByText("en").click());
    expect(screen.getByTestId("partner").textContent).toBe("Partner");
    expect(screen.getByTestId("signout").textContent).toBe("Sign out");
    // es
    act(() => screen.getByText("es").click());
    expect(screen.getByTestId("partner").textContent).toBe("Socio");
    expect(screen.getByTestId("signout").textContent).toBe("Cerrar sesión");
  });

  it("persists the chosen locale and rehydrates from localStorage", () => {
    const first = render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    );
    act(() => {
      screen.getByText("es").click();
    });
    expect(window.localStorage.getItem("newhere.locale")).toBe("es");
    first.unmount();

    // A fresh provider reads the stored locale rather than the French default.
    render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    );
    expect(screen.getByTestId("tagline").textContent).toBe("Entrar en la app");
  });
});
