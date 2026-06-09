import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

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
});
