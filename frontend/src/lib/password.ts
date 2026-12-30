import type { TranslationKey } from "@/i18n";

// Password rule (ADR-112), after the CNIL recommendation for a password used on its own:
// 12 characters with upper case, lower case, digits and special characters. The same rule is set
// on GoTrue (GOTRUE_PASSWORD_*), which has the last word; this copy only gives a clear message
// before the round-trip. SPECIALS must stay equal to the special set in infra/compose.prod.yml.
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_SPECIALS = '!@#$%^&*()_+-=[]{};:"|<>?,./~`';

const RULES: { key: TranslationKey; ok: (value: string) => boolean }[] = [
  {
    key: "auth.password.needLength",
    ok: (v) => v.length >= PASSWORD_MIN_LENGTH,
  },
  { key: "auth.password.needUpper", ok: (v) => /[A-Z]/.test(v) },
  { key: "auth.password.needLower", ok: (v) => /[a-z]/.test(v) },
  { key: "auth.password.needDigit", ok: (v) => /[0-9]/.test(v) },
  {
    key: "auth.password.needSpecial",
    ok: (v) => [...v].some((c) => PASSWORD_SPECIALS.includes(c)),
  },
];

/** What the password still lacks, as message keys. Empty = the rule is met. */
export function missingPasswordRules(value: string): TranslationKey[] {
  return RULES.filter((r) => !r.ok(value)).map((r) => r.key);
}
