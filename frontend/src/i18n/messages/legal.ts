import type { Messages } from "../types";

/** Versioned legal documents, partner PDFs, exports (ADR-103). */
export const legal = {
  "legal.gate.title": {
    fr: "Nos conditions évoluent",
    en: "Our terms are changing",
    es: "Nuestras condiciones cambian",
  },
  "legal.gate.lead": {
    fr: "Pour continuer, merci de lire et d'accepter la nouvelle version :",
    en: "To continue, please read and accept the new version:",
    es: "Para continuar, lee y acepta la nueva versión:",
  },
  "legal.gate.version": {
    fr: "{title} — version {version}",
    en: "{title} — version {version}",
    es: "{title} — versión {version}",
  },
  "legal.gate.read": {
    fr: "Lire le document",
    en: "Read the document",
    es: "Leer el documento",
  },
  "legal.gate.accept": {
    fr: "J'ai lu et j'accepte",
    en: "I have read and accept",
    es: "He leído y acepto",
  },
  "legal.kind.cgu": {
    fr: "Conditions générales d'utilisation",
    en: "Terms of use",
    es: "Condiciones generales de uso",
  },
  "legal.kind.cgv": {
    fr: "Conditions générales de vente",
    en: "Terms of sale",
    es: "Condiciones generales de venta",
  },
  "legal.kind.privacy": {
    fr: "Politique de confidentialité",
    en: "Privacy policy",
    es: "Política de privacidad",
  },

  // admin
  "legal.admin.title": {
    fr: "Documents légaux",
    en: "Legal documents",
    es: "Documentos legales",
  },
  "legal.admin.lead": {
    fr: "Chaque publication crée une nouvelle version. Les acceptations sont conservées version par version.",
    en: "Each publication creates a new version. Acceptances are kept version by version.",
    es: "Cada publicación crea una nueva versión. Las aceptaciones se guardan versión por versión.",
  },
  "legal.admin.publish": {
    fr: "Publier une nouvelle version",
    en: "Publish a new version",
    es: "Publicar una nueva versión",
  },
  "legal.admin.kind": { fr: "Document", en: "Document", es: "Documento" },
  "legal.admin.docTitle": { fr: "Titre", en: "Title", es: "Título" },
  "legal.admin.url": {
    fr: "Lien vers la page (ou déposez un PDF)",
    en: "Link to the page (or upload a PDF)",
    es: "Enlace a la página (o sube un PDF)",
  },
  "legal.admin.pdf": {
    fr: "Fichier PDF",
    en: "PDF file",
    es: "Archivo PDF",
  },
  "legal.admin.summary": {
    fr: "Ce qui change (montré aux membres)",
    en: "What changes (shown to members)",
    es: "Qué cambia (se muestra a los miembros)",
  },
  "legal.admin.reaccept": {
    fr: "Demander à tous les membres de l'accepter à nouveau",
    en: "Ask every member to accept it again",
    es: "Pedir a todos los miembros que la acepten de nuevo",
  },
  "legal.admin.published": {
    fr: "Version {version} publiée.",
    en: "Version {version} published.",
    es: "Versión {version} publicada.",
  },
  "legal.admin.current": {
    fr: "En vigueur",
    en: "In force",
    es: "Vigente",
  },
  "legal.admin.acceptances": {
    fr: "{count} acceptation(s)",
    en: "{count} acceptance(s)",
    es: "{count} aceptación(es)",
  },
  "legal.admin.reacceptFlag": {
    fr: "Réacceptation demandée",
    en: "Re-acceptance requested",
    es: "Nueva aceptación solicitada",
  },

  // partner documents
  "docs.title": {
    fr: "Documents (CGV, droit à l'image…)",
    en: "Documents (terms, image rights…)",
    es: "Documentos (condiciones, derecho de imagen…)",
  },
  "docs.lead": {
    fr: "Vos documents en PDF, montrés aux participants et joints à leur confirmation.",
    en: "Your PDF documents, shown to participants and linked in their confirmation.",
    es: "Tus documentos en PDF, mostrados a los participantes y enlazados en su confirmación.",
  },
  "docs.eventLead": {
    fr: "Documents propres à cet événement : ils remplacent vos documents standard du même type.",
    en: "Documents for this event only: they replace your standard documents of the same type.",
    es: "Documentos solo para este evento: sustituyen a tus documentos estándar del mismo tipo.",
  },
  "docs.kind": { fr: "Type", en: "Type", es: "Tipo" },
  "docs.kind.cgv": {
    fr: "CGV / conditions",
    en: "Terms of sale",
    es: "Condiciones de venta",
  },
  "docs.kind.image_rights": {
    fr: "Droit à l'image",
    en: "Image rights",
    es: "Derecho de imagen",
  },
  "docs.kind.other": { fr: "Autre", en: "Other", es: "Otro" },
  "docs.docTitle": { fr: "Titre", en: "Title", es: "Título" },
  "docs.file": {
    fr: "Fichier PDF",
    en: "PDF file",
    es: "Archivo PDF",
  },
  "docs.add": { fr: "Ajouter", en: "Add", es: "Añadir" },
  "docs.empty": {
    fr: "Aucun document pour l'instant.",
    en: "No documents yet.",
    es: "Aún no hay documentos.",
  },
  "docs.pdfOnly": {
    fr: "Seuls les fichiers PDF sont acceptés.",
    en: "Only PDF files are accepted.",
    es: "Solo se aceptan archivos PDF.",
  },
  "docs.shownTitle": {
    fr: "Documents de l'organisateur",
    en: "Organiser's documents",
    es: "Documentos del organizador",
  },

  // exports
  "exports.title": { fr: "Exports", en: "Exports", es: "Exportaciones" },
  "exports.lead": {
    fr: "Téléchargez vos données en CSV (Excel) ou en PDF. Ces fichiers contiennent des données personnelles : conservez-les en lieu sûr.",
    en: "Download your data as CSV (Excel) or PDF. These files contain personal data: keep them safe.",
    es: "Descarga tus datos en CSV (Excel) o PDF. Estos archivos contienen datos personales: guárdalos en un lugar seguro.",
  },
  "exports.dataset.members": {
    fr: "Membres",
    en: "Members",
    es: "Miembros",
  },
  "exports.dataset.partners": {
    fr: "Partenaires",
    en: "Partners",
    es: "Socios",
  },
  "exports.dataset.events": {
    fr: "Événements",
    en: "Events",
    es: "Eventos",
  },
  "exports.dataset.participants": {
    fr: "Inscrits",
    en: "Registrations",
    es: "Inscritos",
  },
  "exports.dataset.orders": {
    fr: "Paiements",
    en: "Payments",
    es: "Pagos",
  },
  "exports.dataset.offers": {
    fr: "Services et produits",
    en: "Services and products",
    es: "Servicios y productos",
  },
  "exports.dataset.redemptions": {
    fr: "Utilisations des offres",
    en: "Offer uses",
    es: "Usos de las ofertas",
  },
} satisfies Messages;
