/**
 * The branded holding screen used while the app hydrates or a lazy chunk loads.
 *
 * Deliberately dependency-free (no hooks, no context): it renders before the providers exist.
 * The point is that a slow load looks like NewHere loading rather than a blank white document.
 */
export function BrandSplash() {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background"
      role="status"
      aria-live="polite"
    >
      <img
        src="/logo-newhere.png"
        alt="NewHere"
        className="h-10 w-auto animate-pulse"
        width={132}
        height={40}
      />
      <div className="h-1 w-24 overflow-hidden rounded-full bg-secondary">
        <div className="h-full w-1/3 animate-[pulse_1.4s_ease-in-out_infinite] rounded-full bg-brand" />
      </div>
    </div>
  );
}
