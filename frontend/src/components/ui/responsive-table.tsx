import * as React from "react";

import { cn } from "@/lib/utils";

// Mobile-first tabular display (ADR-062): a real <table> on md+, the same rows as stacked,
// labelled cards below md so wide admin tables stay readable on a phone. Built once, reused
// across the backoffice. DS-independent now (semantic tokens); it can wrap the shadcn `Table`
// primitive internally later without changing this API.
export interface Column<T> {
  /** Stable key for React + the column. */
  key: string;
  header: React.ReactNode;
  cell: (row: T) => React.ReactNode;
  /** Extra classes for the cell (and the matching value in card mode). */
  className?: string;
}

export function ResponsiveTable<T>({
  columns,
  rows,
  getRowKey,
  empty,
  className,
}: {
  columns: Column<T>[];
  rows: T[];
  getRowKey: (row: T, index: number) => React.Key;
  empty?: React.ReactNode;
  className?: string;
}) {
  if (rows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {empty ?? "Aucune donnée."}
      </p>
    );
  }

  return (
    <div className={className}>
      {/* md+ : table */}
      <table className="hidden w-full caption-bottom text-sm md:table">
        <thead>
          <tr className="border-b text-left text-muted-foreground">
            {columns.map((col) => (
              <th key={col.key} className="px-3 py-2 font-medium">
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={getRowKey(row, i)} className="border-b last:border-0">
              {columns.map((col) => (
                <td key={col.key} className={cn("px-3 py-2 align-top", col.className)}>
                  {col.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {/* < md : stacked cards */}
      <div className="space-y-2 md:hidden">
        {rows.map((row, i) => (
          <div
            key={getRowKey(row, i)}
            className="space-y-1 rounded-md border p-3 text-sm"
          >
            {columns.map((col) => (
              <div key={col.key} className="flex justify-between gap-3">
                <span className="text-muted-foreground">{col.header}</span>
                <span className={cn("text-right", col.className)}>
                  {col.cell(row)}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
