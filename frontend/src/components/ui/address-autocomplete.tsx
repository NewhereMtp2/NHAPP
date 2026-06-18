import { useEffect, useState } from "react";

import { Input } from "@/components/ui/input";
import { useGeocode } from "@/lib/queries";

// Address field with OSM/Photon autocomplete (ADR-065), proxied via the backend. Stays an
// uncontrolled-form-friendly text input (`name`) — picking a suggestion just fills the value;
// free text remains valid. Suggestions are debounced and only fetched while the field is focused.
export function AddressAutocomplete({
  name,
  id,
  defaultValue,
  placeholder,
}: {
  name: string;
  id?: string;
  defaultValue?: string;
  placeholder?: string;
}) {
  const [value, setValue] = useState(defaultValue ?? "");
  const [debounced, setDebounced] = useState(value);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), 300);
    return () => clearTimeout(t);
  }, [value]);

  const results = useGeocode(open ? debounced : "");
  const suggestions = results.data ?? [];

  return (
    <div className="relative">
      <Input
        id={id}
        name={name}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => {
          setValue(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        // Delay so a suggestion's mousedown is handled before the list unmounts.
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open && suggestions.length > 0 && (
        <ul className="absolute z-50 mt-1 max-h-64 w-full overflow-auto rounded-md border bg-popover py-1 text-popover-foreground shadow-md">
          {suggestions.map((s, i) => (
            <li key={`${s.label}-${i}`}>
              <button
                type="button"
                // onMouseDown (not onClick) fires before the input's onBlur closes the list.
                onMouseDown={(e) => {
                  e.preventDefault();
                  setValue(s.label);
                  setOpen(false);
                }}
                className="block w-full px-3 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground"
              >
                {s.label}
              </button>
            </li>
          ))}
          <li className="px-3 pt-1 text-[10px] text-muted-foreground">
            © OpenStreetMap
          </li>
        </ul>
      )}
    </div>
  );
}
