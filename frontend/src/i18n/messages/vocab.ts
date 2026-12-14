import type { Messages } from "../types";

/**
 * The controlled display vocabularies, translated (ADR-083).
 *
 * These mirror backend enums. The raw values (`local_promotion`, `pending_review`, `semiannual`)
 * stay the contract; only the label is translated — the audit found those raw values leaking to
 * screen in the back-office ("monthly", "pending_review", "duplicate_suggested").
 */
export const vocab = {
  // Offer types (ADR-075) — displayed as "Service & Produit", stored as `offer`.
  "offerType.local_promotion": {
    fr: "Service / produit New Here",
    en: "New Here service / product",
    es: "Servicio / producto New Here",
  },
  "offerType.partner_service": {
    fr: "Service partenaire",
    en: "Partner service",
    es: "Servicio de socio",
  },
  "offerType.affiliate_link": {
    fr: "Lien affilié",
    en: "Affiliate link",
    es: "Enlace de afiliado",
  },

  // Relationship types (ADR-024).
  "relationship.friend": { fr: "Ami·e", en: "Friend", es: "Amistad" },
  "relationship.pro": { fr: "Pro", en: "Professional", es: "Profesional" },
  "relationship.romantic": {
    fr: "Romantique",
    en: "Romantic",
    es: "Romántico",
  },

  // Subscription plans (ADR-016): monthly or 6-month, no free tier/trial.
  "plan.monthly": { fr: "Mensuel", en: "Monthly", es: "Mensual" },
  "plan.semiannual": { fr: "6 mois", en: "6 months", es: "6 meses" },

  // Subscription state, as displayed (ADR-081) — includes the two derived ones.
  "subStatus.incomplete": { fr: "En attente", en: "Pending", es: "Pendiente" },
  "subStatus.active": { fr: "Actif", en: "Active", es: "Activa" },
  "subStatus.cancelling": {
    fr: "Résiliation en cours",
    en: "Cancelling",
    es: "Baja en curso",
  },
  "subStatus.expired": { fr: "Expiré", en: "Expired", es: "Caducada" },
  "subStatus.canceled": { fr: "Résilié", en: "Cancelled", es: "Cancelada" },
  "subStatus.none": { fr: "Aucun", en: "None", es: "Ninguna" },

  // Content lifecycle (events + offers, ADR-072).
  "contentStatus.draft": { fr: "Brouillon", en: "Draft", es: "Borrador" },
  "contentStatus.pending_review": {
    fr: "En attente de validation",
    en: "Awaiting review",
    es: "Pendiente de revisión",
  },
  "contentStatus.published": { fr: "Publié", en: "Published", es: "Publicado" },
  "contentStatus.rejected": { fr: "Refusé", en: "Rejected", es: "Rechazado" },
  "contentStatus.archived": { fr: "Archivé", en: "Archived", es: "Archivado" },

  // Account state (ADR-079).
  "accountStatus.active": { fr: "Actif", en: "Active", es: "Activa" },
  "accountStatus.suspended": {
    fr: "Suspendu",
    en: "Suspended",
    es: "Suspendida",
  },
  "accountStatus.anonymized": {
    fr: "Supprimé",
    en: "Deleted",
    es: "Eliminada",
  },

  // Attendance (ADR-023).
  "attendance.registered": {
    fr: "Inscrit·e",
    en: "Registered",
    es: "Inscrito",
  },
  "attendance.attended": { fr: "Présent·e", en: "Attended", es: "Asistió" },
  "attendance.no_show": { fr: "Absent·e", en: "No-show", es: "No asistió" },

  // Ingestion review (ADR-029/036).
  "ingestStatus.pending": {
    fr: "À valider",
    en: "To review",
    es: "Por revisar",
  },
  "ingestStatus.approved": { fr: "Validé", en: "Approved", es: "Aprobado" },
  "ingestStatus.rejected": { fr: "Refusé", en: "Rejected", es: "Rechazado" },
  "ingestStatus.discarded_duplicate": {
    fr: "Doublon écarté",
    en: "Duplicate discarded",
    es: "Duplicado descartado",
  },
  "duplicateStatus.none": {
    fr: "Aucun doublon",
    en: "No duplicate",
    es: "Sin duplicado",
  },
  "duplicateStatus.duplicate_suggested": {
    fr: "Doublon probable",
    en: "Likely duplicate",
    es: "Duplicado probable",
  },
  "duplicateStatus.confirmed_duplicate": {
    fr: "Doublon confirmé",
    en: "Confirmed duplicate",
    es: "Duplicado confirmado",
  },

  // Report reasons (ADR-024/079).
  "reportReason.spam": { fr: "Spam", en: "Spam", es: "Spam" },
  "reportReason.harassment": {
    fr: "Harcèlement",
    en: "Harassment",
    es: "Acoso",
  },
  "reportReason.inappropriate": {
    fr: "Contenu inapproprié",
    en: "Inappropriate content",
    es: "Contenido inapropiado",
  },
  "reportReason.other": { fr: "Autre", en: "Other", es: "Otro" },

  // How a moderator closed a report (ADR-079).
  "reportAction.dismiss": {
    fr: "Classé sans suite",
    en: "Dismissed",
    es: "Archivada",
  },
  "reportAction.warn": {
    fr: "Avertissement",
    en: "Warning",
    es: "Advertencia",
  },
  "reportAction.suspend": {
    fr: "Compte suspendu",
    en: "Account suspended",
    es: "Cuenta suspendida",
  },

  // Spoken/content languages (ADR-022) — endonyms, deliberately not translated.
  "lang.fr": { fr: "Français", en: "Français", es: "Français" },
  "lang.en": { fr: "English", en: "English", es: "English" },
  "lang.es": { fr: "Español", en: "Español", es: "Español" },
} satisfies Messages;
