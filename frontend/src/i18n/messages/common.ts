import type { Messages } from "../types";

/** Vocabulary shared by every surface: actions, states, units. */
export const common = {
  "app.name": { fr: "NewHere", en: "NewHere", es: "NewHere" },

  // --- Actions ---
  "action.save": { fr: "Enregistrer", en: "Save", es: "Guardar" },
  "action.saving": { fr: "Enregistrement…", en: "Saving…", es: "Guardando…" },
  "action.cancel": { fr: "Annuler", en: "Cancel", es: "Cancelar" },
  "action.close": { fr: "Fermer", en: "Close", es: "Cerrar" },
  "action.edit": { fr: "Modifier", en: "Edit", es: "Editar" },
  "action.delete": { fr: "Supprimer", en: "Delete", es: "Eliminar" },
  "action.archive": { fr: "Archiver", en: "Archive", es: "Archivar" },
  "action.create": { fr: "Créer", en: "Create", es: "Crear" },
  "action.publish": { fr: "Publier", en: "Publish", es: "Publicar" },
  "action.confirm": { fr: "Confirmer", en: "Confirm", es: "Confirmar" },
  "action.back": { fr: "Retour", en: "Back", es: "Volver" },
  "action.search": { fr: "Rechercher", en: "Search", es: "Buscar" },
  "action.loadMore": { fr: "Charger plus", en: "Load more", es: "Cargar más" },
  "action.retry": { fr: "Réessayer", en: "Try again", es: "Reintentar" },
  "action.copy": { fr: "Copier", en: "Copy", es: "Copiar" },
  "action.copied": { fr: "Copié", en: "Copied", es: "Copiado" },
  "action.open": { fr: "Ouvrir", en: "Open", es: "Abrir" },
  "action.send": { fr: "Envoyer", en: "Send", es: "Enviar" },
  "action.approve": { fr: "Valider", en: "Approve", es: "Aprobar" },
  "action.reject": { fr: "Refuser", en: "Reject", es: "Rechazar" },
  "action.details": { fr: "Détails", en: "Details", es: "Detalles" },
  "action.filter": { fr: "Filtrer", en: "Filter", es: "Filtrar" },
  "action.reset": { fr: "Réinitialiser", en: "Reset", es: "Restablecer" },
  "action.viewAll": { fr: "Tout voir", en: "View all", es: "Ver todo" },

  // --- States ---
  "state.loading": { fr: "Chargement…", en: "Loading…", es: "Cargando…" },
  "state.error": {
    fr: "Une erreur est survenue.",
    en: "Something went wrong.",
    es: "Se ha producido un error.",
  },
  "state.empty": {
    fr: "Rien à afficher.",
    en: "Nothing to show.",
    es: "Nada que mostrar.",
  },
  "state.saved": { fr: "Enregistré.", en: "Saved.", es: "Guardado." },
  "state.all": { fr: "Tous", en: "All", es: "Todos" },
  "state.none": { fr: "Aucun", en: "None", es: "Ninguno" },
  "state.yes": { fr: "Oui", en: "Yes", es: "Sí" },
  "state.no": { fr: "Non", en: "No", es: "No" },
  "state.optional": { fr: "facultatif", en: "optional", es: "opcional" },
  "state.required": { fr: "obligatoire", en: "required", es: "obligatorio" },

  // --- Units & pricing ---
  "price.free": { fr: "Gratuit", en: "Free", es: "Gratis" },
  "price.member": { fr: "Abonné·es", en: "Members", es: "Suscriptores" },
  "price.memberFree": {
    fr: "Offert aux abonné·es",
    en: "Free for members",
    es: "Gratis para suscriptores",
  },
  "price.memberDiscount": {
    fr: "−{pct} % abonné·es",
    en: "−{pct}% members",
    es: "−{pct} % suscriptores",
  },
  "action.duplicate": { fr: "Dupliquer", en: "Duplicate", es: "Duplicar" },
  "content.copyOf": {
    fr: "{title} (copie)",
    en: "{title} (copy)",
    es: "{title} (copia)",
  },
  "content.duplicate.title": {
    fr: "Créer une copie ?",
    en: "Create a copy?",
    es: "¿Crear una copia?",
  },
  "content.duplicate.detail": {
    fr: "Le contenu, les catégories, les dates et les photos sont repris. La copie est un brouillon : rien n'est mis en ligne tant que vous ne l'avez pas décidé.",
    en: "Content, categories, dates and photos are copied over. The copy is a draft: nothing goes live until you decide it does.",
    es: "Se copian el contenido, las categorías, las fechas y las fotos. La copia es un borrador: nada se publica hasta que tú lo decidas.",
  },
  "content.duplicated.toast": {
    fr: "Copie créée en brouillon.",
    en: "Copy created as a draft.",
    es: "Copia creada como borrador.",
  },
  "price.presale": { fr: "Prévente", en: "Early bird", es: "Preventa" },
  "price.presaleUntil": {
    fr: "Prévente → {date}",
    en: "Early bird → {date}",
    es: "Preventa → {date}",
  },
  "price.presaleHint": {
    fr: "Tarif prévente jusqu'au {date}, puis {price}.",
    en: "Early-bird price until {date}, then {price}.",
    es: "Precio de preventa hasta el {date}, después {price}.",
  },
  "count.seatsLeft": {
    fr: "{count} place restante|{count} places restantes",
    en: "{count} seat left|{count} seats left",
    es: "Queda {count} plaza|Quedan {count} plazas",
  },

  // --- Generic field labels reused across forms ---
  "field.title": { fr: "Titre", en: "Title", es: "Título" },
  "field.description": {
    fr: "Description",
    en: "Description",
    es: "Descripción",
  },
  "field.name": { fr: "Nom", en: "Name", es: "Nombre" },
  "field.email": { fr: "Email", en: "Email", es: "Correo electrónico" },
  "field.password": { fr: "Mot de passe", en: "Password", es: "Contraseña" },
  "field.phone": { fr: "Téléphone", en: "Phone", es: "Teléfono" },
  "field.status": { fr: "Statut", en: "Status", es: "Estado" },
  "field.category": { fr: "Catégorie", en: "Category", es: "Categoría" },
  "field.date": { fr: "Date", en: "Date", es: "Fecha" },
  "field.price": { fr: "Prix", en: "Price", es: "Precio" },
  "field.image": { fr: "Image", en: "Image", es: "Imagen" },
  "field.language": { fr: "Langue", en: "Language", es: "Idioma" },
  "language.label": { fr: "Langue", en: "Language", es: "Idioma" },

  // --- Uploads ---
  "upload.failed": {
    fr: "L'envoi de l'image a échoué.",
    en: "The image upload failed.",
    es: "No se ha podido subir la imagen.",
  },
  "upload.choose": {
    fr: "Choisir une image",
    en: "Choose an image",
    es: "Elegir una imagen",
  },
  "upload.uploading": { fr: "Envoi…", en: "Uploading…", es: "Subiendo…" },
  "images.hint": {
    fr: "Plusieurs images possibles. L'étoile choisit la couverture, les flèches réordonnent.",
    en: "Several images allowed. The star picks the cover, the arrows reorder them.",
    es: "Puedes subir varias imágenes. La estrella elige la portada y las flechas las reordenan.",
  },
  "upload.partialFailure": {
    fr: "En revanche, les images n'ont pas toutes pu être envoyées : {error}",
    en: "That said, not every image could be uploaded: {error}",
    es: "Sin embargo, no se han podido subir todas las imágenes: {error}",
  },
  "images.cover": { fr: "couverture", en: "cover", es: "portada" },
  "images.setCover": {
    fr: "Choisir comme couverture",
    en: "Set as cover",
    es: "Elegir como portada",
  },
  "images.moveLeft": {
    fr: "Déplacer à gauche",
    en: "Move left",
    es: "Mover a la izquierda",
  },
  "images.moveRight": {
    fr: "Déplacer à droite",
    en: "Move right",
    es: "Mover a la derecha",
  },

  // --- Moderated content (ADR-072/084) ---
  "form.saveDraft": {
    fr: "Enregistrer le brouillon",
    en: "Save draft",
    es: "Guardar borrador",
  },
  "form.submitForReview": {
    fr: "Envoyer à NewHere pour validation",
    en: "Send to NewHere for review",
    es: "Enviar a NewHere para revisión",
  },
  "form.reviewNotice": {
    fr: "NewHere relit vos contenus avant publication : un brouillon reste privé, un envoi à la validation part dans la file de relecture et vous êtes prévenu·e par email de la décision.",
    en: "NewHere reviews your content before it goes live: a draft stays private, a submission joins the review queue, and you get an email with the decision.",
    es: "NewHere revisa tus contenidos antes de publicarlos: un borrador es privado, un envío entra en la cola de revisión y recibes un correo con la decisión.",
  },

  // --- Checkout return (ADR-071) ---
  "checkout.dialog.detail": {
    fr: "Vérifie ta commande, puis tu seras redirigé·e vers le paiement sécurisé.",
    en: "Check your order, then you'll be taken to secure payment.",
    es: "Revisa tu pedido y te llevaremos al pago seguro.",
  },
  "checkout.promoLabel": {
    fr: "Code promo (facultatif)",
    en: "Promo code (optional)",
    es: "Código promocional (opcional)",
  },
  "checkout.promoPlaceholder": { fr: "ACME20", en: "ACME20", es: "ACME20" },
  "checkout.promoHint": {
    fr: "Un code de NewHere ou d'un partenaire. La réduction s'applique au paiement.",
    en: "A code from NewHere or a partner. The discount is applied at checkout.",
    es: "Un código de NewHere o de un socio. El descuento se aplica al pagar.",
  },
  "checkout.confirmed": {
    fr: "Paiement confirmé. Merci !",
    en: "Payment confirmed. Thank you!",
    es: "Pago confirmado. ¡Gracias!",
  },
  "checkout.cancelled": {
    fr: "Paiement annulé — rien n'a été débité.",
    en: "Payment cancelled — nothing was charged.",
    es: "Pago cancelado: no se ha cobrado nada.",
  },
} satisfies Messages;
