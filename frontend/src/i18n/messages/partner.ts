import type { Messages } from "../types";

/** The partner surface: dashboard, their events and services, coupons, team, public page. */
export const partner = {
  // --- Home (dashboard) ---
  "partner.home.hello": {
    fr: "Bonjour {name}",
    en: "Hello {name}",
    es: "Hola {name}",
  },
  "partner.home.lead": {
    fr: "Que voulez-vous faire aujourd'hui ?",
    en: "What would you like to do today?",
    es: "¿Qué quieres hacer hoy?",
  },
  "partner.home.createHint": {
    fr: "Un événement, un cours, un service, un produit ou un bon plan, en 5 étapes.",
    en: "An event, a class, a service, a product or a deal, in 5 steps.",
    es: "Un evento, un curso, un servicio, un producto o un chollo, en 5 pasos.",
  },
  "partner.home.createEventsHint": {
    fr: "Un événement ou un atelier / cours, en 5 étapes.",
    en: "An event or a workshop / class, in 5 steps.",
    es: "Un evento o un taller / curso, en 5 pasos.",
  },
  "partner.home.createOffersHint": {
    fr: "Un service, un produit ou un bon plan, en 5 étapes.",
    en: "A service, a product or a deal, in 5 steps.",
    es: "Un servicio, un producto o un chollo, en 5 pasos.",
  },
  "partner.home.eventsHint": {
    fr: "Vos dates, vos inscrits et le pointage.",
    en: "Your dates, registrations and check-in.",
    es: "Tus fechas, inscritos y control de acceso.",
  },
  "partner.home.offersHint": {
    fr: "Ce que vous proposez aux nouveaux arrivants.",
    en: "What you offer newcomers.",
    es: "Lo que ofreces a los recién llegados.",
  },
  "partner.home.coupons": {
    fr: "Mes coupons et réductions",
    en: "My coupons and discounts",
    es: "Mis cupones y descuentos",
  },
  "partner.home.couponsHint": {
    fr: "Des codes à partager avec votre communauté.",
    en: "Codes to share with your community.",
    es: "Códigos para compartir con tu comunidad.",
  },
  "partner.home.profileHint": {
    fr: "Logo, présentation, contact, CGV et documents.",
    en: "Logo, description, contact, terms and documents.",
    es: "Logo, presentación, contacto, condiciones y documentos.",
  },
  "partner.home.partnershipHint": {
    fr: "Comment fonctionne notre partenariat.",
    en: "How our partnership works.",
    es: "Cómo funciona nuestra colaboración.",
  },
  "partner.home.exportsHint": {
    fr: "Vos données en CSV ou en PDF.",
    en: "Your data as CSV or PDF.",
    es: "Tus datos en CSV o PDF.",
  },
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
  "partner.backToApp": {
    fr: "Retour à l'app",
    en: "Back to the app",
    es: "Volver a la app",
  },

  // --- Dashboard ---

  // --- Events ---
  "partner.events.title": {
    fr: "Mes événements",
    en: "My events",
    es: "Mis eventos",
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
  "partner.events.emptyHint": {
    fr: "Créez votre premier événement ci-dessus pour le proposer aux membres.",
    en: "Create your first event above to offer it to members.",
    es: "Crea arriba tu primer evento para ofrecérselo a los miembros.",
  },

  // --- Coupons ---
  "partner.coupons.title": {
    fr: "Coupons de réduction",
    en: "Discount coupons",
    es: "Cupones de descuento",
  },
  "partner.coupons.detail": {
    fr: "Une réduction sur vos propres événements, services ou abonnements à vos services, à partager avec votre communauté. Le code s'applique à ce que vous vendez, pas à l'abonnement New Here.",
    en: "A discount on your own events, services or subscriptions to your services, to share with your community. The code applies to what you sell, not to the New Here subscription.",
    es: "Un descuento en tus propios eventos, servicios o suscripciones a tus servicios, para compartir con tu comunidad. El código se aplica a lo que vendes, no a la suscripción de New Here.",
  },
  "partner.coupons.code": { fr: "Code", en: "Code", es: "Código" },
  "partner.coupons.discount": {
    fr: "Réduction (%)",
    en: "Discount (%)",
    es: "Descuento (%)",
  },
  "partner.coupons.create": {
    fr: "Créer le coupon",
    en: "Create coupon",
    es: "Crear cupón",
  },

  "partner.coupons.mine": {
    fr: "Mes coupons",
    en: "My coupons",
    es: "Mis cupones",
  },
  "partner.coupons.empty": {
    fr: "Aucun coupon",
    en: "No coupons",
    es: "Sin cupones",
  },
  "partner.coupons.emptyHint": {
    fr: "Créez un coupon ci-dessus pour offrir une réduction.",
    en: "Create a coupon above to offer a discount.",
    es: "Crea un cupón arriba para ofrecer un descuento.",
  },
  "partner.coupons.createdToast": {
    fr: "Coupon {code} créé.",
    en: "Coupon {code} created.",
    es: "Cupón {code} creado.",
  },
  "partner.coupons.uses": {
    fr: "{used} utilisation|{used} utilisations",
    en: "{used} use|{used} uses",
    es: "{used} uso|{used} usos",
  },
  "partner.coupons.usesCapped": {
    fr: "{used}/{max} utilisations",
    en: "{used}/{max} uses",
    es: "{used}/{max} usos",
  },
  "partner.coupons.scope.event": { fr: "Événement", en: "Event", es: "Evento" },
  "partner.coupons.scope.subscription": {
    fr: "Abonnement",
    en: "Subscription",
    es: "Suscripción",
  },
  "partner.coupons.eventTitle": {
    fr: "Créer un coupon événement",
    en: "Create an event coupon",
    es: "Crear un cupón de evento",
  },
  "partner.coupons.eventDetail": {
    fr: "Une réduction (en % ou en euros) sur le billet d'un de vos événements payants, avec un nombre d'utilisations maximum.",
    en: "A discount (percentage or amount) on a ticket for one of your paid events, capped by a number of uses.",
    es: "Un descuento (en % o en euros) en la entrada de uno de tus eventos de pago, con un máximo de usos.",
  },
  "partner.coupons.offerTitle": {
    fr: "Créer un coupon sur un service ou un abonnement",
    en: "Create a coupon for a service or subscription",
    es: "Crear un cupón para un servicio o suscripción",
  },
  "partner.coupons.offerDetail": {
    fr: "Un code que vous distribuez pour un de vos services ou produits : le membre le saisit en l'échangeant, et le nombre d'utilisations est plafonné.",
    en: "A code you hand out for one of your services or products: the member enters it when redeeming, and the number of uses is capped.",
    es: "Un código que repartes para uno de tus servicios o productos: el miembro lo introduce al canjearlo y el número de usos está limitado.",
  },
  "partner.coupons.noOffer": {
    fr: "Aucun service ou produit publié. Créez-en un pour proposer un coupon.",
    en: "No published service or product yet. Create one to offer a coupon.",
    es: "Aún no hay servicios ni productos publicados. Crea uno para ofrecer un cupón.",
  },
  "partner.coupons.scope.offer": {
    fr: "Service & Produit",
    en: "Service & product",
    es: "Servicio y producto",
  },
  "partner.coupons.noPaidEvent": {
    fr: "Aucun événement payant. Créez-en un pour proposer un coupon.",
    en: "No paid event yet. Create one to offer a coupon.",
    es: "Aún no hay eventos de pago. Crea uno para ofrecer un cupón.",
  },
  "partner.coupons.type": { fr: "Type", en: "Type", es: "Tipo" },
  "partner.coupons.typePercent": {
    fr: "Pourcentage (%)",
    en: "Percentage (%)",
    es: "Porcentaje (%)",
  },
  "partner.coupons.typeAmount": {
    fr: "Montant (€)",
    en: "Amount (€)",
    es: "Importe (€)",
  },
  "partner.coupons.value": { fr: "Valeur", en: "Value", es: "Valor" },
  "partner.coupons.max": { fr: "Max", en: "Max", es: "Máx." },
  "partner.coupons.choose": { fr: "Choisir…", en: "Choose…", es: "Elegir…" },

  // --- Invitation ---
  "partner.invite.title": {
    fr: "Invitation partenaire",
    en: "Partner invitation",
    es: "Invitación de socio",
  },
  "partner.invite.intro": {
    fr: "Créez votre compte pour gérer {name} sur NewHere.",
    en: "Create your account to manage {name} on NewHere.",
    es: "Crea tu cuenta para gestionar {name} en NewHere.",
  },
  "partner.invite.used": {
    fr: "Cette invitation a déjà été utilisée.",
    en: "This invitation has already been used.",
    es: "Esta invitación ya se ha utilizado.",
  },
  "partner.invite.accept": {
    fr: "Accepter l'invitation",
    en: "Accept the invitation",
    es: "Aceptar la invitación",
  },
  "partner.invite.mismatch": {
    fr: "Vous êtes connecté·e avec {current}, mais cette invitation est destinée à {invited}.",
    en: "You're signed in as {current}, but this invitation is for {invited}.",
    es: "Has iniciado sesión como {current}, pero esta invitación es para {invited}.",
  },
  "partner.invite.mismatchHint": {
    fr: "Déconnectez-vous, puis créez le compte avec l'adresse invitée pour accepter.",
    en: "Sign out, then create the account with the invited address to accept.",
    es: "Cierra sesión y crea la cuenta con la dirección invitada para aceptar.",
  },
  "partner.invite.submit": {
    fr: "Créer mon compte et rejoindre",
    en: "Create my account and join",
    es: "Crear mi cuenta y unirme",
  },
  "partner.invite.missingToken": {
    fr: "Lien invalide : il manque le jeton d'invitation. Ouvrez le lien depuis l'email reçu.",
    en: "Invalid link: the invitation token is missing. Open the link from the email you received.",
    es: "Enlace no válido: falta el token de invitación. Ábrelo desde el correo recibido.",
  },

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
  "partner.profile.logoSaved": {
    fr: "Logo mis à jour.",
    en: "Logo updated.",
    es: "Logotipo actualizado.",
  },
  "partner.profile.keywords": {
    fr: "Mots-clés",
    en: "Keywords",
    es: "Palabras clave",
  },
  "partner.profile.keywordsHint": {
    fr: "Quelques mots qui décrivent votre activité — ils aident les membres à vous trouver. Entrée pour valider.",
    en: "A few words describing what you do — they help members find you. Press Enter to add.",
    es: "Unas palabras que describan tu actividad: ayudan a que los miembros te encuentren. Pulsa Intro para añadir.",
  },
  "partner.profile.keywordPlaceholder": {
    fr: "ex. café de spécialité, brunch, terrasse…",
    en: "e.g. specialty coffee, brunch, terrace…",
    es: "p. ej. café de especialidad, brunch, terraza…",
  },
  "partner.profile.terms": {
    fr: "Vos conditions générales",
    en: "Your terms and conditions",
    es: "Tus condiciones generales",
  },
  "partner.profile.termsHint": {
    fr: "Affichées sur vos événements et vos Services & Produits, avant l'achat. Annulation, remboursement, retard, ce que le tarif comprend…",
    en: "Shown on your events and services before purchase. Cancellation, refunds, lateness, what the price includes…",
    es: "Se muestran en tus eventos y servicios antes de la compra. Cancelación, reembolsos, retrasos, qué incluye el precio…",
  },
  "partner.profile.termsPlaceholder": {
    fr: "Vos conditions d'annulation, de remboursement, ce que le tarif comprend…",
    en: "Your cancellation and refund terms, what the price includes…",
    es: "Tus condiciones de cancelación y reembolso, qué incluye el precio…",
  },
  "partner.profile.socials": {
    fr: "Réseaux sociaux",
    en: "Social networks",
    es: "Redes sociales",
  },
  "partner.profile.saved": {
    fr: "Page publique enregistrée.",
    en: "Public page saved.",
    es: "Página pública guardada.",
  },

  // --- Team ---
  "partner.profile.savedAt": {
    fr: "Enregistré le {date}",
    en: "Saved on {date}",
    es: "Guardado el {date}",
  },
  "partner.billing.title": {
    fr: "Facturation",
    en: "Billing",
    es: "Facturación",
  },
  "partner.billing.hint": {
    fr: "Ces informations figurent sur les factures mensuelles de commission de New Here. Le numéro de TVA est obligatoire si vous êtes assujetti à la TVA.",
    en: "These details appear on New Here's monthly commission invoices. The VAT number is required if you are VAT-registered.",
    es: "Estos datos figuran en las facturas mensuales de comisión de New Here. El número de IVA es obligatorio si estás sujeto al IVA.",
  },
  "partner.billing.name": {
    fr: "Raison sociale",
    en: "Legal name",
    es: "Razón social",
  },
  "partner.billing.address": {
    fr: "Adresse de facturation",
    en: "Billing address",
    es: "Dirección de facturación",
  },
  "partner.billing.postalCode": {
    fr: "Code postal",
    en: "Postal code",
    es: "Código postal",
  },
  "partner.billing.city": {
    fr: "Ville",
    en: "City",
    es: "Ciudad",
  },
  "partner.billing.country": {
    fr: "Pays (code, ex. FR)",
    en: "Country (code, e.g. FR)",
    es: "País (código, p. ej. FR)",
  },
  "partner.billing.siren": {
    fr: "SIREN (9 chiffres)",
    en: "SIREN (9 digits)",
    es: "SIREN (9 cifras)",
  },
  "partner.billing.vatNumber": {
    fr: "N° de TVA intracommunautaire",
    en: "EU VAT number",
    es: "N.º de IVA intracomunitario",
  },
} satisfies Messages;
