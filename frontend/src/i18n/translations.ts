// Multilingual fr/en/es (ADR-022). users.locale drives the UI language. Kept as plain
// dictionaries (no i18n library at MVP); the shape is ready to swap for one later.
export const LOCALES = ["fr", "en", "es"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "fr";

export const translations = {
  fr: {
    "app.name": "NewHere",
    "home.tagline":
      "Découvrez les événements près de chez vous, rencontrez du monde, profitez des offres partenaires.",
    "home.enter": "Entrer dans l'app",
    "home.partner": "Espace partenaire",
    "home.admin": "Admin",
    "gate.title": "Accès restreint",
    "gate.detail":
      "Connectez-vous avec un compte autorisé pour accéder à cette section.",
    "language.label": "Langue",
    "nav.partner": "Partenaire",
    "nav.admin": "Admin",
    "nav.signout": "Se déconnecter",
  },
  en: {
    "app.name": "NewHere",
    "home.tagline":
      "Discover events near you, meet people around them, and enjoy partner offers.",
    "home.enter": "Enter the app",
    "home.partner": "Partner area",
    "home.admin": "Admin",
    "gate.title": "Restricted access",
    "gate.detail": "Sign in with an authorized account to access this section.",
    "language.label": "Language",
    "nav.partner": "Partner",
    "nav.admin": "Admin",
    "nav.signout": "Sign out",
  },
  es: {
    "app.name": "NewHere",
    "home.tagline":
      "Descubre eventos cerca de ti, conoce gente y aprovecha las ofertas de socios.",
    "home.enter": "Entrar en la app",
    "home.partner": "Área de socios",
    "home.admin": "Admin",
    "gate.title": "Acceso restringido",
    "gate.detail":
      "Inicia sesión con una cuenta autorizada para acceder a esta sección.",
    "language.label": "Idioma",
    "nav.partner": "Socio",
    "nav.admin": "Admin",
    "nav.signout": "Cerrar sesión",
  },
} as const;

export type TranslationKey = keyof (typeof translations)["fr"];
