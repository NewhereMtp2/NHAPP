import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import partnershipEn from "@/content/partnership.en.md?raw";
import partnershipEs from "@/content/partnership.es.md?raw";
import partnershipFr from "@/content/partnership.fr.md?raw";
import { Markdown } from "@/lib/markdown";

describe("Markdown", () => {
  it("renders headings, lists, emphasis and safe links", () => {
    render(
      <Markdown
        source={[
          "# Titre",
          "",
          "Un paragraphe **gras** et *italique*.",
          "",
          "- premier",
          "- second",
          "",
          "1. un",
          "2. deux",
          "",
          "> une citation",
          "",
          "[écrire](mailto:contact@newhere.fr)",
        ].join("\n")}
      />,
    );
    expect(screen.getByRole("heading", { name: "Titre" })).toBeInTheDocument();
    expect(screen.getByText("gras").tagName).toBe("STRONG");
    expect(screen.getByText("italique").tagName).toBe("EM");
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    expect(screen.getByText("une citation")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "écrire" })).toHaveAttribute(
      "href",
      "mailto:contact@newhere.fr",
    );
  });

  it("prints raw HTML as text instead of running it, and drops authoring comments", () => {
    const { container } = render(
      <Markdown
        source={"<!-- note pour l'auteur -->\n\n<script>alert(1)</script>"}
      />,
    );
    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByText(/alert\(1\)/)).toBeInTheDocument();
    expect(container.textContent).not.toContain("note pour l'auteur");
  });

  it("refuses a javascript: link, keeping it as plain text", () => {
    render(<Markdown source={"[clic](javascript:alert(1))"} />);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("renders the partnership page in all three languages", () => {
    for (const [locale, source] of [
      ["fr", partnershipFr],
      ["en", partnershipEn],
      ["es", partnershipEs],
    ] as const) {
      const { container, unmount } = render(<Markdown source={source} />);
      // Every locale must actually have content, not just a placeholder comment (ADR-089).
      expect(container.querySelectorAll("h2, h3, h4").length).toBeGreaterThan(
        2,
      );
      expect(container.textContent, locale).not.toContain("<!--");
      unmount();
    }
  });
});
