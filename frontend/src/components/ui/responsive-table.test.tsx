import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { type Column, ResponsiveTable } from "@/components/ui/responsive-table";

interface Row {
  id: string;
  name: string;
  status: string;
}

const columns: Column<Row>[] = [
  { key: "name", header: "Nom", cell: (r) => r.name },
  { key: "status", header: "Statut", cell: (r) => r.status },
];

describe("ResponsiveTable", () => {
  it("renders both the table and the stacked-card view of the same rows", () => {
    render(
      <ResponsiveTable
        columns={columns}
        rows={[{ id: "1", name: "Alice", status: "active" }]}
        getRowKey={(r) => r.id}
      />,
    );
    // value appears once in the <td> and once in the card → both layouts present
    expect(screen.getAllByText("Alice")).toHaveLength(2);
    // headers: table <th> + card label per row
    expect(screen.getAllByText("Nom").length).toBeGreaterThanOrEqual(2);
  });

  it("renders the empty state when there are no rows", () => {
    render(
      <ResponsiveTable
        columns={columns}
        rows={[]}
        getRowKey={(r) => r.id}
        empty="Rien à afficher"
      />,
    );
    expect(screen.getByText("Rien à afficher")).toBeInTheDocument();
  });
});
