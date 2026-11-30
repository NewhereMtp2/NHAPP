import { Button } from "@/components/ui/button";

// Living style guide for the newhere.fr design language (ADR-090, was "Boulevard" ADR-063). Renders the palette,
// type scale and a few representative NewHere surfaces using ONLY token classes — so it doubles
// as a visual check that the design system is wired before the per-screen re-skin (Phase C).
// Presentational only (no data); safe to keep or delete.
export default function StyleGuide() {
  return (
    <main className="mx-auto max-w-md space-y-10 p-6 pb-16">
      <header>
        <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          NewHere · Montpellier · Design
        </div>
        <h1 className="mt-2 font-serif text-5xl font-normal leading-[0.95] tracking-tight">
          Bienvenue, <span className="italic text-brand-ink">Amelia</span>.
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Direction newhere.fr — fond blanc, encre marine, bleu New Here, Plus
          Jakarta Sans.
        </p>
      </header>

      {/* Palette */}
      <section className="space-y-3">
        <SectionKicker>Palette</SectionKicker>
        <div className="grid grid-cols-3 gap-2">
          <Swatch
            className="bg-background border"
            label="paper"
            sub="background"
            dark
          />
          <Swatch className="bg-foreground" label="ink" sub="foreground" />
          <Swatch
            className="bg-secondary border"
            label="chip"
            sub="secondary"
            dark
          />
          <Swatch className="bg-brand" label="rose" sub="brand" />
          <Swatch
            className="bg-brand-strong"
            label="salmon"
            sub="brand-strong"
          />
          <Swatch className="bg-accent-blue" label="navy" sub="accent-blue" />
          <Swatch className="bg-success" label="vert" sub="success" />
          <Swatch className="bg-rating" label="or" sub="rating" />
          <Swatch className="bg-destructive" label="rouge" sub="destructive" />
        </div>
      </section>

      {/* Brand moment — gradient card */}
      <section className="space-y-3">
        <SectionKicker>Moment de marque</SectionKicker>
        <div className="relative overflow-hidden rounded-lg bg-gradient-to-br from-brand to-brand-strong p-5 text-brand-foreground">
          <div className="font-mono text-[11px] uppercase tracking-[0.15em] opacity-90">
            ✦ Abonnement
          </div>
          <div className="mt-2 max-w-[16rem] font-serif text-2xl leading-tight">
            « Débloque ton Montpellier — événements, rencontres &amp; services.
            »
          </div>
          <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/25 px-4 py-2 text-sm font-medium">
            Voir les formules →
          </div>
        </div>
      </section>

      {/* Type scale */}
      <section className="space-y-3">
        <SectionKicker>Typographie</SectionKicker>
        <div className="space-y-2 rounded-lg border bg-card p-4">
          <div className="font-serif text-4xl leading-none">
            Plus Jakarta Sans 800
          </div>
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
            JetBrains Mono · kicker
          </div>
          <p className="text-sm leading-relaxed">
            Plus Jakarta Sans pour le corps de texte — lisible, chaleureux,
            neutre. Les titres passent en serif éditorial, les libellés en mono
            espacé.
          </p>
          <a
            className="text-sm text-brand-ink underline underline-offset-4"
            href="#"
          >
            Un lien de marque
          </a>
        </div>
      </section>

      {/* Event card */}
      <section className="space-y-3">
        <SectionKicker>Carte événement</SectionKicker>
        <div className="cursor-pointer">
          <div className="relative h-44 overflow-hidden rounded-lg bg-gradient-to-br from-brand to-accent-blue">
            <div className="absolute right-3 top-3 rounded-full bg-black/50 px-3 py-1 font-mono text-[11px] text-white backdrop-blur">
              Gratuit
            </div>
          </div>
          <div className="pt-3">
            <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              Ven. 24 avr · 19:00 · Rencontres
            </div>
            <div className="mt-1.5 font-serif text-2xl leading-tight tracking-tight">
              Pique-nique coucher de soleil au Peyrou
            </div>
            <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
              <span className="rounded-full bg-secondary px-2 py-0.5 text-secondary-foreground">
                7 de la communauté
              </span>
              <span>· 32 en tout</span>
            </div>
          </div>
        </div>
      </section>

      {/* Buttons & chips */}
      <section className="space-y-3">
        <SectionKicker>Composants</SectionKicker>
        <div className="flex flex-wrap gap-2">
          <Button>Action principale</Button>
          <Button variant="secondary">Secondaire</Button>
          <Button variant="outline">Contour</Button>
          <Button variant="destructive">Supprimer</Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {["Tout", "Rencontres", "Food & boissons", "Sport", "Culture"].map(
            (c, i) => (
              <span
                key={c}
                className={
                  i === 0
                    ? "rounded-full bg-primary px-3.5 py-1.5 text-xs text-primary-foreground"
                    : "rounded-full border px-3.5 py-1.5 text-xs"
                }
              >
                {c}
              </span>
            ),
          )}
        </div>
      </section>
    </main>
  );
}

function SectionKicker({ children }: { children: React.ReactNode }) {
  return (
    <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
      {children}
    </div>
  );
}

function Swatch({
  className,
  label,
  sub,
  dark,
}: {
  className: string;
  label: string;
  sub: string;
  dark?: boolean;
}) {
  return (
    <div
      className={`flex h-20 flex-col justify-end rounded-md p-2 ${className}`}
    >
      <div
        className={`text-xs font-medium ${dark ? "text-foreground" : "text-white"}`}
      >
        {label}
      </div>
      <div
        className={`font-mono text-[9px] ${dark ? "text-muted-foreground" : "text-white/80"}`}
      >
        {sub}
      </div>
    </div>
  );
}
