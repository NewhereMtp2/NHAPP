import { useState } from "react";

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

// shadcn Select wired for an uncontrolled FormData form: a hidden input mirrors the chosen value,
// so the surrounding `<form>` still reads it via FormData (ADR-062 — forms stay uncontrolled).
export function SelectField({
  name,
  options,
  defaultValue,
  placeholder,
  ariaLabel,
  className,
  onValueChange,
}: {
  name: string;
  options: { value: string; label: string; disabled?: boolean }[];
  defaultValue?: string;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  // Notified on change, for the rare form that reveals a field based on the selection. The
  // hidden input stays the source of truth for FormData — this is a side channel, not control.
  onValueChange?: (value: string) => void;
}) {
  const [value, setValue] = useState(defaultValue ?? "");
  return (
    <>
      <input type="hidden" name={name} value={value} />
      <Select
        value={value || undefined}
        onValueChange={(v) => {
          setValue(v);
          onValueChange?.(v);
        }}
      >
        <SelectTrigger className={cn("w-44", className)} aria-label={ariaLabel}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((o) => (
              <SelectItem key={o.value} value={o.value} disabled={o.disabled}>
                {o.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </>
  );
}
