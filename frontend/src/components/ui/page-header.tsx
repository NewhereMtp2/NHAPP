import { cn } from "@/lib/utils";

// Editorial page header (Boulevard, ADR-063): a mono uppercase kicker, a large Instrument-Serif
// title with an optional rose-italic accent word, and an optional muted subtitle. The signature
// "magazine" look the client mockup opens every screen with.
export function PageHeader({
  eyebrow,
  title,
  accent,
  subtitle,
  className,
  children,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  accent?: string; // rendered after the title, rose + italic (e.g. a name)
  subtitle?: React.ReactNode;
  className?: string;
  children?: React.ReactNode; // optional trailing element (e.g. an avatar), right-aligned
}) {
  return (
    <div className={cn("flex items-start justify-between gap-3", className)}>
      <div className="min-w-0">
        {eyebrow && (
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
            {eyebrow}
          </p>
        )}
        <h1 className="mt-1 font-serif text-4xl leading-[1.05] tracking-tight">
          {title}
          {accent && <span className="italic text-brand-ink"> {accent}</span>}
        </h1>
        {subtitle && (
          <p className="mt-2 max-w-prose text-sm text-muted-foreground">
            {subtitle}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}

// Section heading (serif) with an optional right-aligned action link/button.
export function SectionHeader({
  title,
  action,
  className,
}: {
  title: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-2",
        className,
      )}
    >
      <h2 className="font-serif text-2xl tracking-tight">{title}</h2>
      {action}
    </div>
  );
}
