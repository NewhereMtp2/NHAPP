// Shared price formatting + subscriber-discount maths. The member discount is a headline selling
// point, so it is shown wherever a paid event/offer appears (card, detail, public embed) rather
// than only on the detail page — hence one helper instead of per-surface arithmetic.

/** "18,00 €" — cents to a localized amount. Falls back to EUR, the only currency at MVP. */
export function formatPrice(
  cents: number | null | undefined,
  currency: string | null | undefined = "eur",
): string {
  const value = (cents ?? 0) / 100;
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: (currency ?? "eur").toUpperCase(),
    }).format(value);
  } catch {
    // Unknown currency code from the API — don't blow up a card over it.
    return `${value.toFixed(2)} ${(currency ?? "eur").toUpperCase()}`;
  }
}

/** What a subscriber actually pays, rounded to the cent. Null when there is no usable discount. */
export function memberPriceCents(
  priceCents: number | null | undefined,
  discountPct: number | null | undefined,
): number | null {
  if (priceCents == null || !discountPct || discountPct <= 0) return null;
  return Math.round(priceCents * (1 - Math.min(discountPct, 100) / 100));
}
