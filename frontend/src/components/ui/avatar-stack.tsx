import { UserAvatar } from "@/components/ui/user-avatar";
import { cn } from "@/lib/utils";

// Overlapping avatar stack (Boulevard mockup): a few faces with a paper ring, optional "+N".
export function AvatarStack({
  people,
  max = 4,
  size = "size-6",
  className,
}: {
  people: { name: string; src?: string | null }[];
  max?: number;
  size?: string;
  className?: string;
}) {
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  return (
    <div className={cn("flex items-center", className)}>
      {shown.map((p, i) => (
        <UserAvatar
          key={i}
          name={p.name}
          src={p.src}
          className={cn(
            size,
            "ring-2 ring-background",
            i > 0 && "-ml-2",
          )}
        />
      ))}
      {extra > 0 && (
        <span
          className={cn(
            size,
            "-ml-2 flex items-center justify-center rounded-full bg-secondary text-[10px] font-medium text-muted-foreground ring-2 ring-background",
          )}
        >
          +{extra}
        </span>
      )}
    </div>
  );
}
