import { Link } from "react-router";

import { cn } from "@/lib/utils";

// A person's name, linked to their public profile when they have an account; plain text for an
// anonymous attendee (no user_id). ADR-024.
export function PersonLink({
  userId,
  name,
  className,
}: {
  userId?: string | null;
  name: string;
  className?: string;
}) {
  if (!userId) return <span className={className}>{name}</span>;
  return (
    <Link
      to={`/app/users/${userId}`}
      onClick={(e) => e.stopPropagation()}
      className={cn("underline-offset-2 hover:underline", className)}
    >
      {name}
    </Link>
  );
}
