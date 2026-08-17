import type { Messages } from "../types";

/**
 * "Services & Produits" — the display wording; the code, API and tables keep `offer` (ADR-075).
 */
export const offers = {
  "offers.eyebrow": { fr: "Partenaires locaux", en: "Local partners", es: "Socios locales" },
  "offers.title": { fr: "Bons", en: "Good", es: "Buenos" },
  "offers.accent": { fr: "plans", en: "deals", es: "planes" },
  "offers.subtitle": {
    fr: "Réductions, services et cadeaux de nos partenaires vérifiés.",
    en: "Discounts, services and gifts from our vetted partners.",
    es: "Descuentos, servicios y regalos de nuestros socios verificados.",
  },
  "offers.empty.title": {
    fr: "Aucun Service & Produit pour le moment",
    en: "No services or products yet",
    es: "Aún no hay servicios ni productos",
  },
  "offers.empty.detail": {
    fr: "Les bons plans de nos partenaires locaux apparaîtront ici. Reviens bientôt !",
    en: "Deals from our local partners will show up here. Check back soon!",
    es: "Aquí aparecerán los planes de nuestros socios locales. ¡Vuelve pronto!",
  },

  // --- Card ---
  "offer.until": { fr: "jusqu'au {date}", en: "until {date}", es: "hasta el {date}" },
  "offer.noEndDate": {
    fr: "sans date de fin",
    en: "no end date",
    es: "sin fecha de fin",
  },
  "offer.featured": { fr: "À la une", en: "Featured", es: "Destacado" },
  "offer.neverUsed": { fr: "Jamais utilisé", en: "Never used", es: "Nunca usado" },
  "offer.usedTimes": {
    fr: "Utilisé {count} fois|Utilisé {count} fois",
    en: "Used {count} time|Used {count} times",
    es: "Usado {count} vez|Usado {count} veces",
  },
  "offer.use": { fr: "En profiter", en: "Redeem", es: "Aprovechar" },
  "offer.useAgain": { fr: "Réutiliser", en: "Redeem again", es: "Volver a usar" },
  "offer.goThere": { fr: "Y aller", en: "Go there", es: "Ir allí" },

  // --- Redeem dialog ---
  "offer.redeem.instructions": {
    fr: "Montre cet écran au commerçant pour valider ton avantage.",
    en: "Show this screen to the merchant to claim your benefit.",
    es: "Muestra esta pantalla en el comercio para obtener tu ventaja.",
  },
  "offer.redeem.discount": { fr: "Réduction appliquée", en: "Discount applied", es: "Descuento aplicado" },
  "offer.redeem.gift": { fr: "Cadeau offert", en: "Free gift", es: "Regalo incluido" },
  "offer.redeem.plain": {
    fr: "Présente ce Service & Produit au commerçant.",
    en: "Show this service or product to the merchant.",
    es: "Muestra este servicio o producto en el comercio.",
  },
  "offer.redeem.usedLabel": { fr: "Utilisé", en: "Used", es: "Usado" },
  "offer.redeem.timesBadge": {
    // "fois" is invariable in French, but both forms are still declared: a message must carry
    // plural forms in every language or in none, or the split silently differs per locale.
    fr: "{count} fois|{count} fois",
    en: "{count} time|{count} times",
    es: "{count} vez|{count} veces",
  },
  "offer.redeem.usableBy": {
    fr: "Peut être utilisé par",
    en: "Can be used by",
    es: "Puede usarlo",
  },
  "offer.redeem.confirm": { fr: "J'ai utilisé", en: "I've used it", es: "Lo he usado" },
  "offer.redeem.toast": {
    fr: "Service & Produit utilisé ({count}×).",
    en: "Service or product used ({count}×).",
    es: "Servicio o producto usado ({count}×).",
  },

  // --- Form (partner + admin) ---
  "offer.form.title": { fr: "Titre", en: "Title", es: "Título" },
  "offer.form.type": { fr: "Type", en: "Type", es: "Tipo" },
  "offer.form.discount": {
    fr: "Réduction (%)",
    en: "Discount (%)",
    es: "Descuento (%)",
  },
  "offer.form.gift": {
    fr: "Cadeau offert",
    en: "Free gift",
    es: "Regalo incluido",
  },
  "offer.form.giftPlaceholder": {
    fr: "ex. un café offert",
    en: "e.g. a free coffee",
    es: "p. ej. un café gratis",
  },
  "offer.form.price": {
    fr: "Prix affiché (€)",
    en: "Displayed price (€)",
    es: "Precio mostrado (€)",
  },
  "offer.form.affiliateUrl": {
    fr: "Lien affilié",
    en: "Affiliate link",
    es: "Enlace de afiliado",
  },
  "offer.form.startsAt": { fr: "Début", en: "Starts", es: "Inicio" },
  "offer.form.endsAt": { fr: "Fin", en: "Ends", es: "Fin" },
  "offer.form.created": {
    fr: "Service & Produit créé.",
    en: "Service or product created.",
    es: "Servicio o producto creado.",
  },
  "offer.form.updated": {
    fr: "Service & Produit mis à jour.",
    en: "Service or product updated.",
    es: "Servicio o producto actualizado.",
  },
  "offer.form.submitted": {
    fr: "Envoyé à NewHere pour validation.",
    en: "Sent to NewHere for review.",
    es: "Enviado a NewHere para su revisión.",
  },

  "offer.form.titlePlaceholder": {
    fr: "Titre du Service & Produit",
    en: "Service or product title",
    es: "Título del servicio o producto",
  },
  "offer.form.cover": {
    fr: "Image de couverture",
    en: "Cover image",
    es: "Imagen de portada",
  },
  "offer.form.publicPrice": {
    fr: "Prix public (€)",
    en: "Public price (€)",
    es: "Precio público (€)",
  },
  "offer.form.memberDiscount": {
    fr: "Réduction abonné·es (%)",
    en: "Member discount (%)",
    es: "Descuento para suscriptores (%)",
  },
  "offer.form.affiliateHint": {
    fr: "Fourni par le partenaire, saisi par NewHere. Cliquable pour les membres.",
    en: "Supplied by the partner, entered by NewHere. Clickable for members.",
    es: "Lo facilita el socio y lo introduce NewHere. Es un enlace para los miembros.",
  },
  "offer.form.affiliateRequired": {
    fr: "Renseigne le lien affilié.",
    en: "Enter the affiliate link.",
    es: "Introduce el enlace de afiliado.",
  },
  "offer.form.titleRequired": {
    fr: "Le titre est requis.",
    en: "A title is required.",
    es: "El título es obligatorio.",
  },
  "offer.form.noEndDate": {
    fr: "Pas de date de fin",
    en: "No end date",
    es: "Sin fecha de fin",
  },
  "offer.form.city": { fr: "Ville", en: "City", es: "Ciudad" },
  "offer.form.featured": { fr: "À la une", en: "Featured", es: "Destacado" },

  // --- Danger zone ---
  "offer.delete.title": {
    fr: "Supprimer ce Service & Produit ?",
    en: "Delete this service or product?",
    es: "¿Eliminar este servicio o producto?",
  },
  "offer.delete.detail": {
    fr: "Suppression définitive. Elle n'est possible que s'il n'a jamais été utilisé — sinon, archive-le.",
    en: "Permanent deletion. Only possible if it has never been used — otherwise archive it.",
    es: "Eliminación definitiva. Solo es posible si nunca se ha usado; si no, archívalo.",
  },
  "offer.archive.title": {
    fr: "Archiver ce Service & Produit ?",
    en: "Archive this service or product?",
    es: "¿Archivar este servicio o producto?",
  },
  "offer.archive.detail": {
    fr: "Il disparaît de l'app, mais l'historique de ses utilisations est conservé pour tes statistiques.",
    en: "It disappears from the app, but its redemption history is kept for your stats.",
    es: "Desaparece de la app, pero se conserva el historial de usos para tus estadísticas.",
  },
  "offer.archived.toast": {
    fr: "Service & Produit archivé.",
    en: "Service or product archived.",
    es: "Servicio o producto archivado.",
  },
  "offer.deleted.toast": {
    fr: "Service & Produit supprimé.",
    en: "Service or product deleted.",
    es: "Servicio o producto eliminado.",
  },
} satisfies Messages;
