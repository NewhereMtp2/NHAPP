import type { Messages } from "../types";

/** Shell chrome: navigation, account menu, landing, role gate. */
export const nav = {
  "nav.exports": { fr: "Exports", en: "Exports", es: "Exportaciones" },
  "nav.legal": {
    fr: "Documents légaux",
    en: "Legal documents",
    es: "Documentos legales",
  },
  "nav.create": {
    fr: "Créer une offre",
    en: "Create an offer",
    es: "Crear una oferta",
  },
  "home.tagline": {
    fr: "Découvrez les événements près de chez vous, rencontrez du monde, profitez des services et produits partenaires.",
    en: "Discover events near you, meet people around them, and enjoy partner services and products.",
    es: "Descubre eventos cerca de ti, conoce gente y aprovecha los servicios y productos de nuestros socios.",
  },
  "home.welcome": {
    fr: "Bienvenue sur NewHere",
    en: "Welcome to NewHere",
    es: "Bienvenido a NewHere",
  },
  "home.enter": {
    fr: "Entrer dans l'app",
    en: "Enter the app",
    es: "Entrar en la app",
  },
  "home.partner": {
    fr: "Espace partenaire",
    en: "Partner area",
    es: "Área de socios",
  },
  "home.admin": { fr: "Admin", en: "Admin", es: "Admin" },

  "gate.title": {
    fr: "Accès restreint",
    en: "Restricted access",
    es: "Acceso restringido",
  },
  "gate.detail": {
    fr: "Connectez-vous avec un compte autorisé pour accéder à cette section.",
    en: "Sign in with an authorized account to access this section.",
    es: "Inicia sesión con una cuenta autorizada para acceder a esta sección.",
  },

  "nav.app": { fr: "App", en: "App", es: "App" },
  "nav.partner": { fr: "Partenaire", en: "Partner", es: "Socio" },
  "nav.admin": { fr: "Admin", en: "Admin", es: "Admin" },
  "nav.signout": { fr: "Se déconnecter", en: "Sign out", es: "Cerrar sesión" },
  "nav.app.discover": { fr: "Découvrir", en: "Discover", es: "Descubrir" },
  "nav.app.registrations": { fr: "Événements", en: "Events", es: "Eventos" },
  "nav.app.connections": {
    fr: "Rencontres",
    en: "Connections",
    es: "Encuentros",
  },
  "nav.app.offers": {
    fr: "Services & Produits",
    en: "Services & Products",
    es: "Servicios y Productos",
  },
  "nav.app.profile": { fr: "Profil", en: "Profile", es: "Perfil" },
  "nav.partner.dashboard": {
    fr: "Tableau de bord",
    en: "Dashboard",
    es: "Panel",
  },
  "nav.partner.events": { fr: "Événements", en: "Events", es: "Eventos" },
  "nav.partner.offers": {
    fr: "Services & Produits",
    en: "Services & Products",
    es: "Servicios y Productos",
  },
  "nav.partner.partnership": {
    fr: "Notre partenariat",
    en: "Our partnership",
    es: "Nuestra colaboración",
  },
  "nav.partner.coupons": { fr: "Coupons", en: "Coupons", es: "Cupones" },
  "nav.partner.team": { fr: "Équipe", en: "Team", es: "Equipo" },
  "nav.partner.profile": { fr: "Profil", en: "Profile", es: "Perfil" },
  "nav.admin.dashboard": {
    fr: "Tableau de bord",
    en: "Dashboard",
    es: "Panel",
  },
  "nav.admin.payments": { fr: "Paiements", en: "Payments", es: "Pagos" },
  "nav.admin.matching": { fr: "Rencontres", en: "Matching", es: "Encuentros" },
  "nav.admin.recommendations": {
    fr: "Recommandations",
    en: "Recommendations",
    es: "Recomendaciones",
  },
  "nav.admin.members": { fr: "Membres", en: "Members", es: "Miembros" },
  "nav.admin.audit": { fr: "Activité", en: "Activity", es: "Actividad" },
  "nav.admin.events": { fr: "Événements", en: "Events", es: "Eventos" },
  "nav.admin.offers": {
    fr: "Services & Produits",
    en: "Services & Products",
    es: "Servicios y Productos",
  },
  "nav.admin.partners": { fr: "Partenaires", en: "Partners", es: "Socios" },
  "nav.admin.scraping": { fr: "Import", en: "Import", es: "Importación" },
  "nav.admin.scraped": { fr: "Importés", en: "Imported", es: "Importados" },
  "nav.admin.sources": { fr: "Sources", en: "Sources", es: "Fuentes" },
  "nav.admin.moderation": {
    fr: "Modération",
    en: "Moderation",
    es: "Moderación",
  },
  "shell.menu": { fr: "Menu", en: "Menu", es: "Menú" },

  "brand.official": { fr: "Officiel", en: "Official", es: "Oficial" },
  "brand.description": {
    fr: "Les événements, services et produits proposés directement par NewHere.",
    en: "The events, services and products offered directly by NewHere.",
    es: "Los eventos, servicios y productos que ofrece directamente NewHere.",
  },
  "publisher.curatedBy": {
    fr: "Sélectionné par {name}",
    en: "Curated by {name}",
    es: "Seleccionado por {name}",
  },
  "publisher.events": {
    fr: "Ses événements",
    en: "Their events",
    es: "Sus eventos",
  },
  "publisher.offers": {
    fr: "Ses Services & Produits",
    en: "Their services & products",
    es: "Sus servicios y productos",
  },
  "publisher.speaks": {
    fr: "Langues parlées : {languages}",
    en: "Languages spoken: {languages}",
    es: "Idiomas: {languages}",
  },
  "publisher.website": { fr: "Site web", en: "Website", es: "Sitio web" },
  "publisher.noEvents": {
    fr: "Aucun événement publié",
    en: "No published events",
    es: "No hay eventos publicados",
  },
  "publisher.noEventsHint": {
    fr: "Les événements de cet éditeur apparaîtront ici.",
    en: "This publisher's events will show up here.",
    es: "Aquí aparecerán los eventos de este editor.",
  },
  "publisher.noOffers": {
    fr: "Aucun Service & Produit",
    en: "No services or products",
    es: "Sin servicios ni productos",
  },
  "publisher.noOffersHint": {
    fr: "Les Services & Produits de cet éditeur apparaîtront ici.",
    en: "This publisher's services and products will show up here.",
    es: "Aquí aparecerán los servicios y productos de este editor.",
  },
  "publisher.terms": {
    fr: "Conditions de {name}",
    en: "{name}'s terms",
    es: "Condiciones de {name}",
  },
  "publisher.termsRead": {
    fr: "Lire les conditions",
    en: "Read the terms",
    es: "Leer las condiciones",
  },
  "publisher.contact": {
    fr: "Contacter l'organisateur",
    en: "Contact the organizer",
    es: "Contactar con el organizador",
  },
  "footer.cgu": {
    fr: "CGU",
    en: "Terms of use",
    es: "Condiciones de uso",
  },
  "footer.terms": {
    fr: "CGV",
    en: "Terms of sale",
    es: "Condiciones de venta",
  },
  "footer.cookies": { fr: "Cookies", en: "Cookies", es: "Cookies" },
  "footer.partnerTerms": {
    fr: "Conditions partenaires",
    en: "Partner terms",
    es: "Condiciones para socios",
  },
  "footer.privacy": {
    fr: "Confidentialité",
    en: "Privacy",
    es: "Privacidad",
  },
  "footer.legal": {
    fr: "Mentions légales",
    en: "Legal notice",
    es: "Aviso legal",
  },
  "footer.contact": { fr: "Contact", en: "Contact", es: "Contacto" },
  "footer.entity": {
    fr: "NEW HERE SAS — Montpellier",
    en: "NEW HERE SAS — Montpellier",
    es: "NEW HERE SAS — Montpellier",
  },
  "notFound.title": {
    fr: "Page introuvable",
    en: "Page not found",
    es: "Página no encontrada",
  },
  "notFound.detail": {
    fr: "Cette page n'existe pas, ou elle a été déplacée.",
    en: "This page doesn't exist, or it has moved.",
    es: "Esta página no existe o se ha movido.",
  },
  "notFound.home": {
    fr: "Retour à la découverte",
    en: "Back to Discover",
    es: "Volver a Descubrir",
  },
} satisfies Messages;
