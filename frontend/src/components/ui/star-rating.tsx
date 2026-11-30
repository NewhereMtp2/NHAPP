import * as React from "react";
import { Star } from "lucide-react";

import { cn } from "@/lib/utils";

interface StarRatingProps {
  /** Current value, 0–max. */
  value: number;
  /** Total stars to render. */
  max?: number;
  /** When set, the stars become interactive and call this on click. */
  onChange?: (value: number) => void;
  /** Star size in px (width = height). */
  size?: number;
  className?: string;
  disabled?: boolean;
  "aria-label"?: string;
}

/**
 * Gold star rating. Read-only when `onChange` is omitted, interactive otherwise.
 * Uses the Boulevard `--rating` token (text-rating) for filled stars (ADR-063).
 */
export function StarRating({
  value,
  max = 5,
  onChange,
  size = 20,
  className,
  disabled,
  "aria-label": ariaLabel,
}: StarRatingProps) {
  const [hover, setHover] = React.useState<number | null>(null);
  const interactive = !!onChange && !disabled;
  const shown = hover ?? value;

  return (
    <div
      className={cn("inline-flex items-center gap-0.5", className)}
      role={interactive ? "radiogroup" : "img"}
      aria-label={ariaLabel ?? `${value} sur ${max}`}
    >
      {Array.from({ length: max }, (_, i) => {
        const n = i + 1;
        const filled = n <= shown;
        const StarIcon = (
          <Star
            style={{ width: size, height: size }}
            className={cn(
              "transition-colors",
              filled
                ? "fill-rating text-rating"
                : "fill-transparent text-border",
            )}
          />
        );
        if (!interactive) return <span key={n}>{StarIcon}</span>;
        return (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={n === value}
            aria-label={`${n}`}
            className="rounded-sm leading-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onMouseEnter={() => setHover(n)}
            onMouseLeave={() => setHover(null)}
            onClick={() => onChange(n)}
          >
            {StarIcon}
          </button>
        );
      })}
    </div>
  );
}
