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
      <EventForm
        categories={categories}
        submitting={false}
        onSubmit={onSubmit}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Créer" }));

    expect(screen.getByText("Le titre est requis.")).toBeInTheDocument();
    expect(
      screen.getByText("Sélectionne au moins une catégorie."),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits the optional end time alongside the start", async () => {
    const onSubmit = vi.fn();
    renderForm(
      <EventForm
        categories={categories}
        submitting={false}
        onSubmit={onSubmit}
      />,
    );

    await userEvent.type(
      screen.getByPlaceholderText("Titre de l'événement"),
      "Expo",
    );
    await userEvent.click(screen.getByLabelText("Concert"));
    const start = "2999-01-01T18:00";
    const end = "2999-01-01T21:30";
    await userEvent.type(screen.getByLabelText("Début"), start);
    await userEvent.type(screen.getByLabelText("Heure de fin"), end);
    await userEvent.click(screen.getByRole("button", { name: "Créer" }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const values = onSubmit.mock.calls[0][0];
    expect(values.start_at).toBe(new Date(start).toISOString());
    expect(values.end_at).toBe(new Date(end).toISOString());
  });

  it("rejects an end time that precedes its start", async () => {
    const onSubmit = vi.fn();
    renderForm(
      <EventForm
        categories={categories}
        submitting={false}
        onSubmit={onSubmit}
      />,
    );

    await userEvent.type(
      screen.getByPlaceholderText("Titre de l'événement"),
      "Expo",
    );
    await userEvent.click(screen.getByLabelText("Concert"));
    await userEvent.type(screen.getByLabelText("Début"), "2999-01-01T18:00");
    await userEvent.type(
      screen.getByLabelText("Heure de fin"),
      "2999-01-01T17:00",
    );
    await userEvent.click(screen.getByRole("button", { name: "Créer" }));

    expect(
      screen.getByText("L'heure de fin doit suivre l'heure de début."),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("'Publier' forces published while 'Enregistrer' keeps the chosen status", async () => {
    const onSubmit = vi.fn();
    renderForm(
      <EventForm
        categories={categories}
        withPublish
        submitting={false}
        submitLabel="Enregistrer"
        onSubmit={onSubmit}
      />,
    );

    await userEvent.type(
      screen.getByPlaceholderText("Titre de l'événement"),
      "Expo",
    );
    await userEvent.click(screen.getByLabelText("Concert"));
    await userEvent.type(screen.getByLabelText("Début"), "2999-01-01T18:00");

    // Status select defaults to draft → "Enregistrer" keeps it.
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(onSubmit.mock.calls[0][0].status).toBe("draft");

    await userEvent.click(screen.getByRole("button", { name: "Publier" }));
    expect(onSubmit.mock.calls[1][0].status).toBe("published");
  });

  it("edit mode hides the date fields (PATCH can't change occurrences)", () => {
    renderForm(
      <EventForm
        mode="edit"
        categories={categories}
        submitting={false}
        initialValues={{
          title: "Expo",
          category_slugs: ["concert"],
          is_free: true,
        }}
        onSubmit={vi.fn()}
      />,
    );
    // Title prefilled, no "Dates" field in edit mode.
    expect(screen.getByDisplayValue("Expo")).toBeInTheDocument();
    expect(screen.queryByText("Dates")).not.toBeInTheDocument();
  });
});
