import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PageHeader } from "@/components/ui/page-header";

describe("PageHeader", () => {
  it("renders the eyebrow, title, rose accent and subtitle", () => {
    render(
      <PageHeader
        eyebrow="Montpellier · Avril"
        title="Bienvenue,"
        accent="Amelia"
        subtitle="Voilà la suite."
      />,
    );
    expect(screen.getByText("Montpellier · Avril")).toBeInTheDocument();
    expect(screen.getByText("Amelia")).toBeInTheDocument();
    expect(screen.getByText("Voilà la suite.")).toBeInTheDocument();
    // The title is an h1 (one editorial heading per screen).
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Bienvenue, Amelia",
    );
  });
});
