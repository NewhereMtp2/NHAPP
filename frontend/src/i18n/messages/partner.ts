import type { Messages } from "../types";

/** The partner surface: dashboard, their events and services, coupons, team, public page. */
export const partner = {
  // --- Access ---
  "partner.noPartner.title": {
    fr: "Aucun espace partenaire lié à ce compte",
    en: "No partner space linked to this account",
    es: "No hay ningún espacio de socio vinculado a esta cuenta",
  },
  "partner.noPartner.detail": {
    fr: "Cet espace est réservé aux commerces et associations partenaires de NewHere. Si vous pensez y avoir droit, écrivez-nous et nous relierons votre compte.",
    en: "This area is for NewHere's partner businesses and organizations. If you think you should have access, write to us and we'll link your account.",
    es: "Esta área es para los comercios y entidades socias de NewHere. Si crees que deberías tener acceso, escríbenos y vincularemos tu cuenta.",
  },
  "partner.noPartner.contact": {
    fr: "Contacter NewHere",
    en: "Contact NewHere",
    es: "Contactar con NewHere",
  },
  "partner.backToApp": { fr: "Retour à l'app", en: "Back to the app", es: "Volver a la app" },

  // --- Dashboard ---
  "partner.dashboard.title": {
    fr: "Tableau de bord",
    en: "Dashboard",
    es: "Panel",
  },
  "partner.dashboard.events": { fr: "Événements publiés", en: "Published events", es: "Eventos publicados" },
  "partner.dashboard.offers": {
    fr: "Services & Produits publiés",
    en: "Published services & products",
    es: "Servicios y productos publicados",
  },
  "partner.dashboard.registrations": { fr: "Inscriptions", en: "Registrations", es: "Inscripciones" },
  "partner.dashboard.redemptions": { fr: "Utilisations", en: "Redemptions", es: "Usos" },

  // --- Events ---
  "partner.events.title": { fr: "Mes événements", en: "My events", es: "Mis eventos" },
  "partner.events.new": { fr: "Nouvel événement", en: "New event", es: "Nuevo evento" },
  "partner.events.empty": {
    fr: "Vous n'avez pas encore créé d'événement.",
    en: "You haven't created an event yet.",
    es: "Aún no has creado ningún evento.",
  },
  "partner.events.reviewNotice": {
    fr: "Vos contenus sont relus par NewHere avant publication. Vous êtes prévenu·e par email dès qu'une décision est prise.",
    en: "NewHere reviews your content before it goes live. You'll get an email as soon as a decision is made.",
    es: "NewHere revisa tus contenidos antes de publicarlos. Recibirás un correo en cuanto haya una decisión.",
  },
  "partner.events.rejected": {
    fr: "Refusé : {reason}",
    en: "Rejected: {reason}",
    es: "Rechazado: {reason}",
  },
  "partner.submitForReview": {
    fr: "Envoyer à la validation",
    en: "Submit for review",
    es: "Enviar a revisión",
  },

  // --- Offers ---
  "partner.offers.title": {
    fr: "Mes Services & Produits",
    en: "My services & products",
    es: "Mis servicios y productos",
  },
  "partner.offers.new": {
    fr: "Nouveau Service & Produit",
    en: "New service or product",
    es: "Nuevo servicio o producto",
  },
  "partner.offers.empty": {
    fr: "Vous n'avez pas encore créé de Service & Produit.",
    en: "You haven't created a service or product yet.",
    es: "Aún no has creado ningún servicio o producto.",
  },

  "partner.tab.active": { fr: "En cours", en: "Active", es: "Activos" },
  "partner.tab.archived": { fr: "Archivés", en: "Archived", es: "Archivados" },
  "partner.offers.create": {
    fr: "Créer un Service & Produit",
    en: "Create a service or product",
    es: "Crear un servicio o producto",
  },
  "partner.offers.emptyArchived": {
    fr: "Aucun Service & Produit archivé",
    en: "No archived service or product",
    es: "Ningún servicio o producto archivado",
  },
  "partner.offers.emptyHint": {
    fr: "Créez votre premier Service & Produit ci-dessus pour le proposer à vos clients.",
    en: "Create your first service or product above to offer it to your customers.",
    es: "Crea arriba tu primer servicio o producto para ofrecérselo a tus clientes.",
  },
  "partner.offers.redemptions": {
    fr: "{count} utilisation|{count} utilisations",
    en: "{count} redemption|{count} redemptions",
    es: "{count} uso|{count} usos",
  },
  "partner.awaitingReview": {
    fr: "En attente de validation",
    en: "Awaiting review",
    es: "Pendiente de revisión",
  },
  "partner.publicPage": {
    fr: "page publique",
    en: "public page",
    es: "página pública",
  },
  "partner.unpublish": { fr: "Dépublier", en: "Unpublish", es: "Despublicar" },
  "partner.manage": { fr: "Gérer", en: "Manage", es: "Gestionar" },
  "partner.editEvent.title": {
    fr: "Modifier l'événement",
    en: "Edit the event",
    es: "Editar el evento",
  },
  "partner.editEvent.detail": {
    fr: "Modifiez la description et ajoutez ou retirez des dates. Une date déjà réservée ne peut pas être retirée ici : passez par l'annulation de la date.",
    en: "Edit the description and add or remove dates. A date with bookings can't be removed here — cancel the date instead.",
    es: "Edita la descripción y añade o quita fechas. Una fecha con inscritos no se puede quitar aquí: cancela la fecha.",
  },
  "partner.events.create": {
    fr: "Créer un événement",
    en: "Create an event",
    es: "Crear un evento",
  },
  "partner.events.emptyArchived": {
    fr: "Aucun événement archivé",
    en: "No archived event",
    es: "Ningún evento archivado",
  },
  "partner.events.emptyHint": {
    fr: "Créez votre premier événement ci-dessus pour le proposer aux membres.",
    en: "Create your first event above to offer it to members.",
    es: "Crea arriba tu primer evento para ofrecérselo a los miembros.",
  },

  // --- Coupons ---
  "partner.coupons.title": {
    fr: "Créer un coupon d'abonnement",
    en: "Create a subscription coupon",
    es: "Crear un cupón de suscripción",
  },
  "partner.coupons.detail": {
    fr: "Une réduction sur l'abonnement NewHere, à partager avec votre communauté. Le code s'applique au paiement de l'abonnement.",
    en: "A discount on the NewHere subscription, to share with your community. The code applies at subscription checkout.",
    es: "Un descuento en la suscripción a NewHere para compartir con tu comunidad. El código se aplica al pagar la suscripción.",
  },
  "partner.coupons.code": { fr: "Code", en: "Code", es: "Código" },
  "partner.coupons.discount": { fr: "Réduction (%)", en: "Discount (%)", es: "Descuento (%)" },
  "partner.coupons.create": { fr: "Créer le coupon", en: "Create coupon", es: "Crear cupón" },
  "partner.coupons.created": { fr: "Coupon créé.", en: "Coupon created.", es: "Cupón creado." },

  // --- Public page / profile ---
  "partner.profile.title": {
    fr: "Ma page publique",
    en: "My public page",
    es: "Mi página pública",
  },
  "partner.profile.detail": {
    fr: "Ce que les membres voient de votre structure : logo, description, liens et langues parlées.",
    en: "What members see of your business: logo, description, links and languages spoken.",
    es: "Lo que los miembros ven de tu negocio: logotipo, descripción, enlaces e idiomas.",
  },
  "partner.profile.logo": { fr: "Logo", en: "Logo", es: "Logotipo" },
  "partner.profile.website": { fr: "Site web", en: "Website", es: "Sitio web" },
  "partner.profile.languages": {
    fr: "Langues parlées",
    en: "Languages spoken",
    es: "Idiomas hablados",
  },
  "partner.profile.changeLogo": {
    fr: "Changer le logo",
    en: "Change logo",
    es: "Cambiar el logotipo",
  },
  "partner.profile.activityDescription": {
    fr: "Description de l'activité",
    en: "Description of your business",
    es: "Descripción de tu actividad",
  },
  "partner.profile.descriptionPlaceholder": {
    fr: "Présentez votre activité…",
    en: "Introduce your business…",
    es: "Presenta tu actividad…",
  },
  "partner.profile.address": { fr: "Adresse", en: "Address", es: "Dirección" },
  "partner.profile.contactEmail": {
    fr: "Email de contact (public)",
    en: "Contact email (public)",
    es: "Correo de contacto (público)",
  },
  "partner.profile.contactPhone": {
    fr: "Téléphone de contact (public)",
    en: "Contact phone (public)",
    es: "Teléfono de contacto (público)",
  },
  "partner.profile.contactHint": {
    fr: "Affiché sur votre page et sur vos événements, pour que les membres puissent vous poser une question. Laissez vide pour ne rien publier.",
    en: "Shown on your page and your events so members can ask you a question. Leave empty to publish nothing.",
    es: "Se muestra en tu página y en tus eventos para que los miembros puedan preguntarte. Déjalo vacío para no publicar nada.",
  },
  "partner.profile.saved": {
    fr: "Page publique enregistrée.",
    en: "Public page saved.",
    es: "Página pública guardada.",
  },

  // --- Team ---
  "partner.team.title": { fr: "Mon équipe", en: "My team", es: "Mi equipo" },
  "partner.team.invite": { fr: "Inviter", en: "Invite", es: "Invitar" },
  "partner.team.pending": {
    fr: "{count} invitation en attente|{count} invitations en attente",
    en: "{count} pending invitation|{count} pending invitations",
    es: "{count} invitación pendiente|{count} invitaciones pendientes",
  },
} satisfies Messages;
