import { describe, expect, it } from "vitest";

import { translate } from "@/i18n";
import { messages } from "@/i18n/messages";
import { LOCALES, type Locale } from "@/i18n/types";

/**
 * Guardrails on the catalogue itself (ADR-083).
 *
 * `satisfies Messages` already makes a missing *key* a compile error; these cover what types
 * can't: an empty string, a placeholder that only exists in one language, and a plural form
 * declared in French but forgotten in Spanish. Each of those ships as a broken sentence rather
 * than a build failure.
 */
const entries = Object.entries(messages) as [string, Record<Locale, string>][];

/** `{name}` placeholders used by a message, as a sorted, deduped list. */
function placeholders(text: string): string[] {
  return [...new Set(text.match(/\{(\w+)\}/g) ?? [])].sort();
}

describe("message catalogue", () => {
  it("has a non-empty translation in every locale", () => {
    const holes: string[] = [];
    for (const [key, entry] of entries) {
      for (const locale of LOCALES) {
        if (!entry[locale]?.trim()) holes.push(`${key} [${locale}]`);
      }
    }
    expect(holes).toEqual([]);
  });

  it("uses the same placeholders across locales", () => {
    const mismatches: string[] = [];
    for (const [key, entry] of entries) {
      const reference = placeholders(entry.fr);
      for (const locale of LOCALES) {
        const found = placeholders(entry[locale]);
        if (found.join(",") !== reference.join(",")) {
          mismatches.push(`${key} [${locale}]: ${found} vs fr ${reference}`);
        }
      }
    }
    expect(mismatches).toEqual([]);
  });

  it("declares plural forms in every locale or in none", () => {
    const partial = entries
      .filter(([, entry]) => {
        const plural = LOCALES.map((l) => entry[l].includes("|"));
        return plural.some(Boolean) && !plural.every(Boolean);
      })
      .map(([key]) => key);
    expect(partial).toEqual([]);
  });

  it("interpolates parameters and picks the plural form per locale", () => {
    // French keeps the singular at 0, English does not — the reason this goes through
    // Intl.PluralRules rather than `count > 1`.
    expect(translate("fr", "count.seatsLeft", { count: 0 })).toBe(
      "0 place restante",
    );
    expect(translate("en", "count.seatsLeft", { count: 0 })).toBe(
      "0 seats left",
    );
    expect(translate("fr", "count.seatsLeft", { count: 3 })).toBe(
      "3 places restantes",
    );
    expect(translate("es", "count.seatsLeft", { count: 1 })).toBe(
      "Queda 1 plaza",
    );
  });

  it("falls back to French when a locale has no entry, and echoes an unknown key", () => {
    expect(translate("en", "app.name")).toBe("NewHere");
    // @ts-expect-error — an unknown key is a compile error; at runtime it must not blow up.
    expect(translate("en", "nope.not.a.key")).toBe("nope.not.a.key");
  });

  it("leaves an unmatched placeholder alone instead of emptying it", () => {
    expect(translate("fr", "event.card.viewAria", {})).toBe("Voir {title}");
  });
});
