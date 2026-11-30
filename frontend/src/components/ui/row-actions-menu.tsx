import { MoreHorizontal } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";

// A per-row "⋯" menu grouping secondary actions (archive, delete, …) so the row stays uncluttered
// and new actions can be added over time. Each action confirms in a dialog before running.
export interface RowAction {
  label: string;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  successMessage?: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<unknown>;
}

export function RowActionsMenu({
  actions,
  disabled = false,
}: {
  actions: RowAction[];
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [active, setActive] = useState<RowAction | null>(null);
  if (actions.length === 0) return null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size="icon"
            variant="ghost"
            disabled={disabled}
            aria-label="Plus d'actions"
          >
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {actions.map((a) => (
            <DropdownMenuItem
              key={a.label}
              className={
                a.destructive ? "text-destructive focus:text-destructive" : ""
              }
              onSelect={() => setActive(a)}
            >
              {a.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog
        open={active !== null}
        onOpenChange={(o) => !o && setActive(null)}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{active?.title}</DialogTitle>
            <DialogDescription>{active?.description}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActive(null)}>
              {t("action.cancel")}
            </Button>
            <Button
              variant={active?.destructive ? "destructive" : "default"}
              onClick={() => {
                const a = active;
                setActive(null);
                Promise.resolve(a?.onConfirm())
                  .then(
                    () => a?.successMessage && toast.success(a.successMessage),
                  )
                  .catch((e) => toast.error(errorMessage(e)));
              }}
            >
              {active?.confirmLabel ?? "Confirmer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
