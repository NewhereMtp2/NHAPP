// Deep link to Google Maps from a free-text address/place — no API key, no SDK (the `query`
// param resolves free text). Opens the Maps app on mobile, maps.google.com on desktop.
export function googleMapsUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    query,
  )}`;
}
