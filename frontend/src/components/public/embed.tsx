import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n";

// Shared chrome for the two embeddable lists (ADR-077). These render inside an iframe on the
// WordPress corporate site: no AppShell, no nav, no account menu — the host page provides all of
// that. Kept deliberately narrow (frame + pager + empty) rather than a generic list abstraction.

export function EmbedFrame({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    // No min-h-screen: the iframe is sized by the host page, and a forced viewport height would
    // leave a large blank band under short content.
    <main className="mx-auto w-full max-w-5xl space-y-4 p-4">
      <header className="space-y-1">
        <h1 className="font-serif text-3xl leading-tight">{title}</h1>
        {intro && <p className="text-sm text-muted-foreground">{intro}</p>}
      </header>
      {children}
    </main>
  );
}

/** Offset pager. `total` drives the range label so the visitor knows how deep the list goes. */
export function EmbedPager({
  total,
  limit,
  offset,
  onOffset,
}: {
  total: number;
  limit: number;
  offset: number;
  onOffset: (offset: number) => void;
}) {
  const { t } = useTranslation();
  if (total <= limit) return null;
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + limit, total);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
      <span className="font-mono text-xs text-muted-foreground">
        {t("admin.pager.range", { from, to, total })}
      </span>
      <div className="flex gap-1">
        <Button
          size="sm"
          variant="outline"
          disabled={offset === 0}
          onClick={() => onOffset(Math.max(0, offset - limit))}
        >
          {t("public.previous")}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={to >= total}
          onClick={() => onOffset(offset + limit)}
        >
          {t("public.next")}
        </Button>
      </div>
    </div>
  );
}

export function EmbedEmpty({ message }: { message: string }) {
  return (
    <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
      {message}
    </p>
  );
}
