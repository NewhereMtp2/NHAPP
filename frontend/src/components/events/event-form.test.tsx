import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { EventForm } from "@/components/events/event-form";
import type { Category } from "@/lib/queries";

const categories = [{ slug: "concert", label: "Concert" }] as Category[];

// EventForm's address field autocompletes via a TanStack Query hook → needs a client in context.
function renderForm(ui: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

describe("EventForm", () => {
  it("blocks submit and shows inline errors when required fields are empty", async () => {
    const onSubmit = vi.fn();
    renderForm(
      <EventForm categories={categories} submitting={false} onSubmit={onSubmit} />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Créer" }));

    expect(screen.getByText("Le titre est requis.")).toBeInTheDocument();
    expect(
      screen.getByText("Sélectionne au moins une catégorie."),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("edit mode hides the date fields (PATCH can't change occurrences)", () => {
    renderForm(
      <EventForm
        mode="edit"
        categories={categories}
        submitting={false}
        initialValues={{ title: "Expo", category_slugs: ["concert"], is_free: true }}
        onSubmit={vi.fn()}
      />,
    );
    // Title prefilled, no "Dates" field in edit mode.
    expect(screen.getByDisplayValue("Expo")).toBeInTheDocument();
    expect(screen.queryByText("Dates")).not.toBeInTheDocument();
  });
});
