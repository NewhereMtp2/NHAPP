import type { Messages } from "../types";

/** The unauthenticated surface: the WordPress embeds and the per-event ticket widget (ADR-017/077). */
export const publicPages = {
  "public.events.title": {
    fr: "Les événements à venir",
    en: "Upcoming events",
    es: "Próximos eventos",
  },
  "public.offers.title": {
    fr: "Services & Produits",
    en: "Services & products",
    es: "Servicios y productos",
  },
  "public.events.intro": {
    fr: "Les prochaines sorties à Montpellier, sélectionnées par NewHere.",
    en: "The next outings in Montpellier, curated by NewHere.",
    es: "Los próximos planes en Montpellier, seleccionados por NewHere.",
  },
  "public.offers.claim": {
    fr: "Profiter de l'offre",
    en: "Get this offer",
    es: "Aprovechar la oferta",
  },
  "public.offers.intro": {
    fr: "Les avantages négociés chez nos partenaires locaux, réservés aux abonné·es.",
    en: "Benefits negotiated with our local partners, for members only.",
    es: "Ventajas negociadas con nuestros socios locales, solo para suscriptores.",
  },
  "public.allPrices": {
    fr: "Tous les tarifs",
    en: "All prices",
    es: "Todos los precios",
  },
  "public.memberPriceIs": {
    fr: "soit {price}",
    en: "i.e. {price}",
    es: "es decir, {price}",
  },
  "public.allTypes": {
    fr: "Tous les types",
    en: "All types",
    es: "Todos los tipos",
  },
  "public.allCategories": {
    fr: "Toutes les catégories",
    en: "All categories",
    es: "Todas las categorías",
  },
  "public.by": { fr: "Par {name}", en: "By {name}", es: "Por {name}" },
  "public.search": { fr: "Rechercher…", en: "Search…", es: "Buscar…" },
  "public.empty": {
    fr: "Rien à afficher pour l'instant.",
    en: "Nothing to show right now.",
    es: "Nada que mostrar por ahora.",
  },
  "public.previous": { fr: "Précédent", en: "Previous", es: "Anterior" },
  "public.next": { fr: "Suivant", en: "Next", es: "Siguiente" },
  "public.memberPerk": {
    fr: "Prix abonné·es NewHere",
    en: "NewHere member price",
    es: "Precio para suscriptores de NewHere",
  },

  // --- Ticket widget ---
  "public.ticket.name": {
    fr: "Nom et prénom",
    en: "Full name",
    es: "Nombre y apellidos",
  },
  "public.ticket.email": { fr: "Email", en: "Email", es: "Correo electrónico" },
  "public.ticket.emailHint": {
    fr: "Ton billet et l'invitation aux rencontres partent à cette adresse.",
    en: "Your ticket and the connections invite go to this address.",
    es: "Tu entrada y la invitación a los encuentros se envían a esta dirección.",
  },
  "public.ticket.pickDate": { fr: "Choisir", en: "Choose", es: "Elegir" },
  "public.ticket.register": {
    fr: "S'inscrire",
    en: "Register",
    es: "Apuntarme",
  },
  "public.ticket.buy": {
    fr: "Acheter mon billet",
    en: "Buy my ticket",
    es: "Comprar mi entrada",
  },
  "public.ticket.matchOptIn": {
    fr: "Apparaître dans la liste de rencontres",
    en: "Appear in the connections list",
    es: "Aparecer en la lista de encuentros",
  },
  "public.ticket.matchOptInHint": {
    fr: "Après l'événement, NewHere t'envoie la liste des autres participant·es qui ont coché cette case. Si l'intérêt est réciproque, vous recevez chacun les coordonnées de l'autre — jamais avant.",
    en: "After the event, NewHere emails you the other attendees who ticked this box. If the interest is mutual, you each get the other's contact details — never before.",
    es: "Tras el evento, NewHere te envía la lista de los demás asistentes que marcaron esta casilla. Si el interés es mutuo, cada uno recibe los datos del otro; nunca antes.",
  },
  "public.ticket.done": {
    fr: "C'est noté ! Vérifie ta boîte mail : ton billet vient de partir.",
    en: "All set! Check your inbox — your ticket is on its way.",
    es: "¡Listo! Revisa tu correo: tu entrada ya va en camino.",
  },
  "public.ticket.organizerOnly": {
    fr: "Cet événement est géré par son organisateur. L'inscription se fait sur sa page.",
    en: "This event is run by its organizer. Registration happens on their page.",
    es: "Este evento lo gestiona su organizador. La inscripción se hace en su página.",
  },
  "public.ticket.organizerLink": {
    fr: "Aller sur la page de l'organisateur",
    en: "Go to the organizer's page",
    es: "Ir a la página del organizador",
  },
} satisfies Messages;
