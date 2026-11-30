import { Inbox, type LucideIcon } from "lucide-react";
import * as React from "react";

import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";

// Mobile-first tabular display (ADR-062): the shadcn `Table` primitive on md+, the same rows as
// stacked labelled cards below md so wide admin tables stay readable on a phone. Built once,
// reused across the backoffice. This API stays stable across the design system.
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
  emptyIcon,
  emptyHint,
  className,
}: {
  columns: Column<T>[];
  rows: T[];
  getRowKey: (row: T, index: number) => React.Key;
  empty?: React.ReactNode;
  emptyIcon?: LucideIcon;
  emptyHint?: React.ReactNode;
  className?: string;
}) {
  const { t } = useTranslation();
  if (rows.length === 0) {
    const Icon = emptyIcon ?? Inbox;
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Icon />
          </EmptyMedia>
          <EmptyTitle>{empty ?? t("state.empty")}</EmptyTitle>
          {emptyHint && <EmptyDescription>{emptyHint}</EmptyDescription>}
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className={className}>
      {/* md+ : shadcn Table */}
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((col) => (
                <TableHead key={col.key}>{col.header}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, i) => (
              <TableRow key={getRowKey(row, i)}>
                {columns.map((col) => (
                  <TableCell
                    key={col.key}
                    className={cn("align-top", col.className)}
                  >
                    {col.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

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
