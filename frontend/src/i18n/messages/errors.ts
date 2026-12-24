import type { Messages } from "../types";

/**
 * User-facing text for the backend's stable Problem Details `code` (ADR-035/045/083).
 *
 * Keyed `error.<code>` so `errorMessage()` can look one up directly. A code with no entry falls
 * back to the server's `detail`/`title` — English, but truthful — rather than a blank toast.
 */
export const errors = {
  "error.retryLater": {
    fr: "Merci de réessayer plus tard.",
    en: "Please try again later.",
    es: "Vuelve a intentarlo más tarde.",
  },

  "error.partner_suspended": {
    fr: "Ce partenaire est suspendu : ses contenus ne peuvent pas être créés ni modifiés.",
    en: "This partner is suspended: its content cannot be created or changed.",
    es: "Este socio está suspendido: no se puede crear ni modificar su contenido.",
  },
  "error.partner_has_history": {
    fr: "Ce partenaire a des membres, des offres, des ventes ou des utilisateurs : archivez-le plutôt.",
    en: "This partner has members, offers, sales or users: archive it instead.",
    es: "Este socio tiene miembros, ofertas, ventas o usuarios: archívelo en su lugar.",
  },
  "error.invalid_partner_status": {
    fr: "Action impossible dans le statut actuel du partenaire.",
    en: "Not possible in the partner's current status.",
    es: "No es posible en el estado actual del socio.",
  },
  "error.invalid_partner_type": {
    fr: "Type de partenaire inconnu.",
    en: "Unknown partner type.",
    es: "Tipo de socio desconocido.",
  },
  "error.invitation_not_pending": {
    fr: "Cette invitation n'est plus en attente.",
    en: "This invitation is no longer pending.",
    es: "Esta invitación ya no está pendiente.",
  },
  "error.invalid_siren": {
    fr: "Le SIREN doit comporter 9 chiffres (ex. 123 456 789).",
    en: "The SIREN must be 9 digits (e.g. 123 456 789).",
    es: "El SIREN debe tener 9 cifras (p. ej. 123 456 789).",
  },
  "error.invalid_vat_number": {
    fr: "Numéro de TVA intracommunautaire invalide (ex. FR12123456789).",
    en: "Invalid intra-EU VAT number (e.g. FR12123456789).",
    es: "Número de IVA intracomunitario no válido (p. ej. FR12123456789).",
  },
  "error.invalid_billing_country": {
    fr: "Le pays doit être un code à 2 lettres (ex. FR).",
    en: "The country must be a 2-letter code (e.g. FR).",
    es: "El país debe ser un código de 2 letras (p. ej. FR).",
  },

  "error.unauthorized": {
    fr: "Connecte-toi pour continuer.",
    en: "Sign in to continue.",
    es: "Inicia sesión para continuar.",
  },
  "error.invalid_token": {
    fr: "Session invalide ou expirée, reconnecte-toi.",
    en: "Your session is invalid or expired — sign in again.",
    es: "Sesión no válida o caducada, vuelve a iniciar sesión.",
  },
  "error.account_suspended": {
    fr: "Ce compte a été suspendu. Réponds au dernier email de NewHere si tu penses qu'il s'agit d'une erreur.",
    en: "This account has been suspended. Reply to NewHere's last email if you believe this is a mistake.",
    es: "Esta cuenta ha sido suspendida. Responde al último correo de NewHere si crees que es un error.",
  },
  "error.account_closed": {
    fr: "Ce compte a été supprimé. Crée un nouveau compte pour revenir sur NewHere.",
    en: "This account has been deleted. Create a new one to come back to NewHere.",
    es: "Esta cuenta ha sido eliminada. Crea una nueva para volver a NewHere.",
  },
  "error.subscription_required": {
    fr: "Un abonnement actif est requis pour accéder à l'app.",
    en: "An active subscription is required to use the app.",
    es: "Se necesita una suscripción activa para usar la app.",
  },
  "error.forbidden": {
    fr: "Tu n'as pas accès à cette ressource.",
    en: "You don't have access to this resource.",
    es: "No tienes acceso a este recurso.",
  },
  "error.invite_email_mismatch": {
    fr: "Cette invitation est destinée à une autre adresse e-mail.",
    en: "This invitation is for a different email address.",
    es: "Esta invitación es para otra dirección de correo.",
  },
  "error.not_found": {
    fr: "Ressource introuvable.",
    en: "Not found.",
    es: "No encontrado.",
  },
  "error.event_not_found": {
    fr: "Événement introuvable.",
    en: "Event not found.",
    es: "Evento no encontrado.",
  },
  "error.event_not_published": {
    fr: "Cet événement n'est pas encore publié.",
    en: "This event isn't published yet.",
    es: "Este evento aún no está publicado.",
  },
  "error.occurrence_not_found": {
    fr: "Cette date est introuvable.",
    en: "That date could not be found.",
    es: "No se encuentra esa fecha.",
  },
  "error.registration_not_found": {
    fr: "Aucune inscription correspondante.",
    en: "No matching registration.",
    es: "No hay ninguna inscripción que coincida.",
  },
  "error.user_not_found": {
    fr: "Profil introuvable.",
    en: "Profile not found.",
    es: "Perfil no encontrado.",
  },
  "error.partner_not_found": {
    fr: "Partenaire introuvable.",
    en: "Partner not found.",
    es: "Socio no encontrado.",
  },
  "error.offer_not_found": {
    fr: "Service & Produit introuvable.",
    en: "Service or product not found.",
    es: "Servicio o producto no encontrado.",
  },
  "error.image_not_found": {
    fr: "Image introuvable.",
    en: "Image not found.",
    es: "Imagen no encontrada.",
  },
  "error.invalid_entity_type": {
    fr: "Type d'entité invalide.",
    en: "Invalid entity type.",
    es: "Tipo de entidad no válido.",
  },
  "error.not_a_participant": {
    fr: "Participe à l'événement (et active les rencontres) pour y accéder.",
    en: "Attend the event (and turn connections on) to access this.",
    es: "Asiste al evento (y activa los encuentros) para acceder.",
  },
  "error.invalid_match_token": {
    fr: "Lien de rencontres invalide ou expiré.",
    en: "This connections link is invalid or expired.",
    es: "Este enlace de encuentros no es válido o ha caducado.",
  },
  "error.invalid_relationship_type": {
    fr: "Type de relation inconnu.",
    en: "Unknown relationship type.",
    es: "Tipo de relación desconocido.",
  },
  "error.invalid_match_target": {
    fr: "Ce participant n'est pas disponible.",
    en: "That person isn't available.",
    es: "Esa persona no está disponible.",
  },
  "error.cannot_moderate_anonymous": {
    fr: "Un participant anonyme ne peut pas être bloqué ou signalé.",
    en: "An anonymous attendee can't be blocked or reported.",
    es: "No se puede bloquear ni denunciar a un asistente anónimo.",
  },
  "error.invitation_not_found": {
    fr: "Invitation introuvable.",
    en: "Invitation not found.",
    es: "Invitación no encontrada.",
  },
  "error.scraped_event_not_found": {
    fr: "Événement importé introuvable.",
    en: "Imported event not found.",
    es: "Evento importado no encontrado.",
  },
  "error.subscription_not_found": {
    fr: "Abonnement introuvable.",
    en: "Subscription not found.",
    es: "Suscripción no encontrada.",
  },
  "error.order_not_found": {
    fr: "Commande introuvable.",
    en: "Order not found.",
    es: "Pedido no encontrado.",
  },
  "error.report_not_found": {
    fr: "Signalement introuvable.",
    en: "Report not found.",
    es: "Denuncia no encontrada.",
  },
  "error.report_already_resolved": {
    fr: "Ce signalement a déjà été traité.",
    en: "This report has already been handled.",
    es: "Esta denuncia ya se ha gestionado.",
  },
  "error.invalid_moderation_action": {
    fr: "Action de modération inconnue.",
    en: "Unknown moderation action.",
    es: "Acción de moderación desconocida.",
  },
  "error.occurrence_cancelled": {
    fr: "Cette date a été annulée.",
    en: "This date was cancelled.",
    es: "Esta fecha se ha cancelado.",
  },
  "error.occurrence_has_participants": {
    fr: "Cette date a des inscrit·es : passe par l'annulation de la date.",
    en: "This date has attendees — use the cancel-date flow instead.",
    es: "Esta fecha tiene inscritos: usa el flujo de cancelación de fecha.",
  },
  "error.event_requires_occurrence": {
    fr: "Un événement doit garder au moins une date.",
    en: "An event must keep at least one date.",
    es: "Un evento debe conservar al menos una fecha.",
  },
  "error.event_sold_out": {
    fr: "Cette date est complète.",
    en: "This date is sold out.",
    es: "Esta fecha está completa.",
  },
  "error.not_registered": {
    fr: "Tu n'es pas inscrit·e à cette date.",
    en: "You're not registered for this date.",
    es: "No estás inscrito en esta fecha.",
  },
  "error.no_active_subscription": {
    fr: "Aucun abonnement actif.",
    en: "No active subscription.",
    es: "No hay ninguna suscripción activa.",
  },
  "error.subscription_already_active": {
    fr: "Ton abonnement est déjà actif. Pour revenir sur une résiliation, réactive-le depuis ton profil.",
    en: "Your subscription is already running. To undo a cancellation, resume it from your profile.",
    es: "Tu suscripción ya está activa. Para deshacer una baja, reactívala desde tu perfil.",
  },
  "error.invalid_checkin_code": {
    fr: "Code de check-in invalide.",
    en: "Invalid check-in code.",
    es: "Código de check-in no válido.",
  },
  "error.already_reviewed": {
    fr: "Cet élément a déjà été traité.",
    en: "This item has already been handled.",
    es: "Este elemento ya se ha gestionado.",
  },
  "error.invite_not_pending": {
    fr: "Cette invitation a déjà été utilisée.",
    en: "This invitation has already been used.",
    es: "Esta invitación ya se ha utilizado.",
  },
  "error.account_already_anonymized": {
    fr: "Ce compte est déjà supprimé.",
    en: "This account is already deleted.",
    es: "Esta cuenta ya está eliminada.",
  },
  "error.invite_expired": {
    fr: "Cette invitation a expiré.",
    en: "This invitation has expired.",
    es: "Esta invitación ha caducado.",
  },
  "error.validation_error": {
    fr: "Certains champs sont invalides.",
    en: "Some fields are invalid.",
    es: "Algunos campos no son válidos.",
  },
  "error.invalid_role": {
    fr: "Rôle inconnu.",
    en: "Unknown role.",
    es: "Rol desconocido.",
  },
  "error.invalid_status": {
    fr: "Statut invalide.",
    en: "Invalid status.",
    es: "Estado no válido.",
  },
  "error.invalid_plan": {
    fr: "Formule inconnue.",
    en: "Unknown plan.",
    es: "Plan desconocido.",
  },
  "error.invalid_kind": {
    fr: "Type invalide.",
    en: "Invalid type.",
    es: "Tipo no válido.",
  },
  "error.invalid_city": {
    fr: "Ville inconnue.",
    en: "Unknown city.",
    es: "Ciudad desconocida.",
  },
  "error.invalid_category": {
    fr: "Catégorie invalide.",
    en: "Invalid category.",
    es: "Categoría no válida.",
  },
  "error.invalid_recurrence": {
    fr: "Récurrence inconnue.",
    en: "Unknown recurrence.",
    es: "Recurrencia desconocida.",
  },
  "error.invalid_offer_type": {
    fr: "Type de Service & Produit inconnu.",
    en: "Unknown service or product type.",
    es: "Tipo de servicio o producto desconocido.",
  },
  "error.invalid_locale": {
    fr: "Langue non supportée.",
    en: "Unsupported language.",
    es: "Idioma no compatible.",
  },
  "error.partner_required": {
    fr: "Un partenaire est requis.",
    en: "A partner is required.",
    es: "Se requiere un socio.",
  },
  "error.city_mismatch": {
    fr: "La ville de l'événement doit correspondre à celle du partenaire.",
    en: "The event's city must match the partner's.",
    es: "La ciudad del evento debe coincidir con la del socio.",
  },
  "error.missing_start": {
    fr: "Date de début manquante.",
    en: "Missing start date.",
    es: "Falta la fecha de inicio.",
  },
  "error.event_is_free": {
    fr: "Cet événement est gratuit : utilise l'inscription.",
    en: "This event is free — just register.",
    es: "Este evento es gratuito: solo tienes que inscribirte.",
  },
  "error.event_not_free": {
    fr: "Événement payant : passe par le paiement.",
    en: "Paid event — go through checkout.",
    es: "Evento de pago: pasa por el pago.",
  },
  "error.event_not_registerable": {
    fr: "Cet événement n'est pas géré par NewHere : l'inscription se fait sur la page de l'organisateur.",
    en: "NewHere doesn't run this event — register on the organizer's page.",
    es: "NewHere no organiza este evento: inscríbete en la página del organizador.",
  },
  "error.event_has_participants": {
    fr: "Cet événement a des inscrit·es : archive-le plutôt que de le supprimer.",
    en: "This event has attendees — archive it instead of deleting it.",
    es: "Este evento tiene inscritos: archívalo en vez de eliminarlo.",
  },
  "error.offer_has_redemptions": {
    fr: "Ce Service & Produit a déjà été utilisé : archive-le plutôt que de le supprimer.",
    en: "This service or product has been used — archive it instead of deleting it.",
    es: "Este servicio o producto ya se ha usado: archívalo en vez de eliminarlo.",
  },
  "error.promo_invalid": {
    fr: "Code promo invalide.",
    en: "Invalid promo code.",
    es: "Código promocional no válido.",
  },
  "error.promo_expired": {
    fr: "Code promo expiré.",
    en: "This promo code has expired.",
    es: "Este código promocional ha caducado.",
  },
  "error.promo_exhausted": {
    fr: "Code promo épuisé.",
    en: "This promo code has been used up.",
    es: "Este código promocional se ha agotado.",
  },
  "error.payment_provider_error": {
    fr: "Le paiement a été refusé. Réessaie ou utilise un autre moyen de paiement.",
    en: "The payment was declined. Try again or use another payment method.",
    es: "El pago ha sido rechazado. Inténtalo de nuevo o usa otro método de pago.",
  },
  "error.internal_error": {
    fr: "Une erreur interne est survenue. Réessaie plus tard.",
    en: "Something went wrong on our side. Please try again later.",
    es: "Se ha producido un error por nuestra parte. Inténtalo más tarde.",
  },
  "error.adult_confirmation_required": {
    fr: "La New Here App est réservée aux personnes majeures.",
    en: "The New Here App is for adults only.",
    es: "La New Here App está reservada a personas mayores de edad.",
  },
  "error.code_invalid": {
    fr: "Ce code ne correspond pas. Vérifiez le dernier email reçu.",
    en: "This code doesn't match. Check the latest email you received.",
    es: "Este código no coincide. Revisa el último correo recibido.",
  },
  "error.code_expired": {
    fr: "Ce code a expiré. Demandez-en un nouveau.",
    en: "This code has expired. Request a new one.",
    es: "Este código ha caducado. Solicita uno nuevo.",
  },
  "error.code_too_many_attempts": {
    fr: "Pour votre sécurité, demandez un nouveau code.",
    en: "For your security, request a new code.",
    es: "Por tu seguridad, solicita un código nuevo.",
  },
  "error.code_resend_too_soon": {
    fr: "Patientez 30 secondes avant de renvoyer un code.",
    en: "Wait 30 seconds before resending a code.",
    es: "Espera 30 segundos antes de reenviar un código.",
  },
} satisfies Messages;
