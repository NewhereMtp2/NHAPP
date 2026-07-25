// User-facing messages keyed by the backend's stable Problem Details `code` (ADR-035/045).
// FR only for now (i18n later, ADR-022). Falls back to the server detail/title, then a generic.

import { ApiError } from "@/lib/api";

const ERROR_MESSAGES: Record<string, string> = {
  unauthorized: "Connecte-toi pour continuer.",
  invalid_token: "Session invalide ou expirée, reconnecte-toi.",
  subscription_required: "Un abonnement actif est requis pour accéder à l'app.",
  forbidden: "Tu n'as pas accès à cette ressource.",
  invite_email_mismatch:
    "Cette invitation est destinée à une autre adresse e-mail.",
  not_found: "Ressource introuvable.",
  event_not_found: "Événement introuvable.",
  event_not_published: "Cet événement n'est pas encore publié.",
  occurrence_not_found: "Cette date est introuvable.",
  registration_not_found: "Aucune inscription correspondante.",
  partner_not_found: "Partenaire introuvable.",
  offer_not_found: "Service & Produit introuvable.",
  image_not_found: "Image introuvable.",
  invalid_entity_type: "Type d'entité invalide.",
  not_a_participant:
    "Participe à l'événement (et active le matching) pour accéder aux rencontres.",
  invalid_match_token: "Lien de rencontres invalide ou expiré.",
  invalid_relationship_type: "Type de relation inconnu.",
  invalid_match_target: "Ce participant n'est pas disponible.",
  cannot_moderate_anonymous:
    "Un participant anonyme ne peut pas être bloqué ou signalé.",
  invitation_not_found: "Invitation introuvable.",
  scraped_event_not_found: "Événement (scraping) introuvable.",
  subscription_not_found: "Abonnement introuvable.",
  order_not_found: "Commande introuvable.",
  occurrence_cancelled: "Cette date a été annulée.",
  event_sold_out: "Cette date est complète.",
  not_registered: "Tu n'es pas inscrit à cette date.",
  no_active_subscription: "Aucun abonnement actif à annuler.",
  invalid_checkin_code: "Code de check-in invalide.",
  already_reviewed: "Cet élément a déjà été traité.",
  invite_not_pending: "Cette invitation a déjà été utilisée.",
  account_already_anonymized: "Ce compte est déjà supprimé.",
  invite_expired: "Cette invitation a expiré.",
  validation_error: "Certains champs sont invalides.",
  invalid_role: "Rôle inconnu.",
  invalid_status: "Statut invalide.",
  invalid_plan: "Formule inconnue.",
  invalid_kind: "Type invalide.",
  invalid_city: "Ville inconnue.",
  invalid_category: "Catégorie invalide.",
  invalid_recurrence: "Récurrence inconnue.",
  invalid_offer_type: "Type de Service & Produit inconnu.",
  invalid_locale: "Langue non supportée.",
  partner_required: "Un partenaire est requis.",
  city_mismatch:
    "La ville de l'événement doit correspondre à celle du partenaire.",
  missing_start: "Date de début manquante.",
  event_is_free: "Cet événement est gratuit ; utilise l'inscription.",
  event_not_free: "Événement payant ; passe par le paiement.",
  event_not_registerable:
    "Cet événement n'est pas géré par NewHere : l'inscription se fait sur le site de l'organisateur.",
  promo_invalid: "Code promo invalide.",
  promo_expired: "Code promo expiré.",
  promo_exhausted: "Code promo épuisé.",
  internal_error: "Une erreur interne est survenue. Réessaie plus tard.",
};

/** Human message for any thrown value, preferring the typed backend code. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    return (
      ERROR_MESSAGES[err.problem.code] ??
      err.problem.detail ??
      err.problem.title
    );
  }
  if (err instanceof Error) return err.message;
  return "Une erreur est survenue.";
}
