import type { Messages } from "../types";

/** Beta (ADR-090): plans, Premium teasers, profile situation. */
export const beta = {
  // ---- profile ----
  "beta.profile.situation": {
    fr: "Ma situation",
    en: "My situation",
    es: "Mi situación",
  },
  "beta.profile.language": {
    fr: "Langue de l'application",
    en: "App language",
    es: "Idioma de la app",
  },
  "beta.profile.languageHint": {
    fr: "Utilisée pour l'interface, les événements et vos notifications.",
    en: "Used for the interface, events and your notifications.",
    es: "Se usa para la interfaz, los eventos y tus notificaciones.",
  },
  "beta.profile.shared": {
    fr: "Coordonnées partagées avec mes connexions",
    en: "Contact details shared with my connections",
    es: "Datos de contacto compartidos con mis conexiones",
  },
  "beta.profile.sharedHint": {
    fr: "Seuls les canaux cochés (et renseignés) seront visibles par les personnes avec qui vous matchez.",
    en: "Only the ticked (and filled-in) channels are visible to people you match with.",
    es: "Solo los canales marcados (y rellenados) serán visibles para las personas con las que conectes.",
  },
  "beta.contact.email": { fr: "Email", en: "Email", es: "Email" },
  "beta.contact.phone": { fr: "Téléphone", en: "Phone", es: "Teléfono" },
  "beta.contact.whatsapp": { fr: "WhatsApp", en: "WhatsApp", es: "WhatsApp" },
  "beta.contact.telegram": { fr: "Telegram", en: "Telegram", es: "Telegram" },
  "beta.contact.instagram": {
    fr: "Instagram",
    en: "Instagram",
    es: "Instagram",
  },

  // ---- plans ----
  "beta.plans.title": { fr: "Formules", en: "Plans", es: "Planes" },
  "beta.plans.current": { fr: "Votre formule", en: "Your plan", es: "Tu plan" },
  "beta.plans.soon": {
    fr: "Bientôt disponible",
    en: "Coming soon",
    es: "Próximamente",
  },
  "beta.plans.free": { fr: "Gratuite", en: "Free", es: "Gratuito" },
  "beta.plans.free.f1": {
    fr: "Tous les événements et l'agenda",
    en: "All events and the calendar",
    es: "Todos los eventos y la agenda",
  },
  "beta.plans.free.f2": {
    fr: "Rencontres après les événements",
    en: "Meet people after events",
    es: "Conexiones después de los eventos",
  },
  "beta.plans.free.f3": {
    fr: "Cadeaux de bienvenue partenaires",
    en: "Partner welcome gifts",
    es: "Regalos de bienvenida de socios",
  },
  "beta.plans.premium": { fr: "Premium", en: "Premium", es: "Premium" },
  "beta.plans.premium.f1": {
    fr: "Tarifs membres sur les événements",
    en: "Member prices on events",
    es: "Precios de miembro en eventos",
  },
  "beta.plans.premium.f2": {
    fr: "Réductions chez les partenaires",
    en: "Partner discounts",
    es: "Descuentos en socios",
  },
  "beta.plans.premium.f3": {
    fr: "Opportunités exclusives",
    en: "Exclusive opportunities",
    es: "Oportunidades exclusivas",
  },
  "beta.plans.coaching": { fr: "Coaching", en: "Coaching", es: "Coaching" },
  "beta.plans.coaching.f1": {
    fr: "Tout Premium",
    en: "Everything in Premium",
    es: "Todo Premium",
  },
  "beta.plans.coaching.f2": {
    fr: "Accompagnement personnalisé à l'installation",
    en: "One-to-one help settling in",
    es: "Acompañamiento personalizado para instalarte",
  },
  "beta.plans.coaching.f3": {
    fr: "Un city connector dédié",
    en: "A dedicated city connector",
    es: "Un city connector dedicado",
  },

  // ---- Premium teasers ----
  "beta.premium.price": {
    fr: "{price} en Premium",
    en: "{price} with Premium",
    es: "{price} con Premium",
  },
  "beta.premium.save": {
    fr: "Économisez {amount} avec Premium (bientôt disponible)",
    en: "Save {amount} with Premium (coming soon)",
    es: "Ahorra {amount} con Premium (próximamente)",
  },
  "beta.premium.badge": { fr: "Premium", en: "Premium", es: "Premium" },
  "beta.premium.offerLocked": {
    fr: "Réduction réservée aux membres Premium (bientôt disponible)",
    en: "Discount reserved for Premium members (coming soon)",
    es: "Descuento reservado a miembros Premium (próximamente)",
  },

  // ---- Discover ----
  "beta.discover.offers": {
    fr: "Services & produits pour vous",
    en: "Services & products for you",
    es: "Servicios y productos para ti",
  },
  "beta.discover.events": {
    fr: "Événements pour vous",
    en: "Events for you",
    es: "Eventos para ti",
  },
  "beta.discover.allOffers": {
    fr: "Tous les services & produits",
    en: "All services & products",
    es: "Todos los servicios y productos",
  },
} satisfies Messages;
