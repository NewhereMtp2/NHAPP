import type { Messages } from "../types";

/** Everything the member surface says about events: cards, discovery, bookings, detail. */
export const events = {
  // --- Card ---
  "event.card.view": { fr: "Voir", en: "View", es: "Ver" },
  "event.card.viewAria": {
    fr: "Voir {title}",
    en: "View {title}",
    es: "Ver {title}",
  },
  "event.card.featured": { fr: "À la une", en: "Featured", es: "Destacado" },
  "event.card.registered": {
    fr: "Inscrit ✓",
    en: "Registered ✓",
    es: "Inscrito ✓",
  },
  "event.card.noDateLeft": {
    fr: "Plus de date à venir",
    en: "No upcoming date",
    es: "Sin próximas fechas",
  },
  "event.card.unavailable": {
    fr: "Indisponible",
    en: "Unavailable",
    es: "No disponible",
  },
  "event.card.register": { fr: "S'inscrire", en: "Register", es: "Apuntarme" },
  "event.card.buy": {
    fr: "Acheter mon billet",
    en: "Buy my ticket",
    es: "Comprar mi entrada",
  },
  "event.card.organizerPage": {
    fr: "Voir chez l'organisateur",
    en: "See on organizer's page",
    es: "Ver en la página del organizador",
  },

  // --- Toasts ---
  "event.toast.registered": {
    fr: "Inscription confirmée : {title}.",
    en: "You're registered for {title}.",
    es: "Inscripción confirmada: {title}.",
  },
  "event.toast.cancelled": {
    fr: "Inscription annulée : {title}.",
    en: "Registration cancelled: {title}.",
    es: "Inscripción cancelada: {title}.",
  },
  "event.toast.bought": {
    fr: "Billet acheté : {title}.",
    en: "Ticket purchased: {title}.",
    es: "Entrada comprada: {title}.",
  },

  // --- Discover ---
  "discover.title": { fr: "Rien que", en: "Just for", es: "Solo para" },
  "discover.accent": { fr: "pour toi", en: "you", es: "ti" },
  "discover.subtitle": {
    fr: "Une sélection d'événements d'après tes centres d'intérêt.",
    en: "A selection of events based on your interests.",
    es: "Una selección de eventos según tus intereses.",
  },
  "discover.find": { fr: "Trouver →", en: "Find →", es: "Buscar →" },
  "discover.empty.title": {
    fr: "Pas encore de recommandation",
    en: "No recommendations yet",
    es: "Aún no hay recomendaciones",
  },
  "discover.empty.detail": {
    fr: "Renseigne tes centres d'intérêt dans ton profil pour des suggestions sur mesure — ou explore tous les événements.",
    en: "Add your interests to your profile for tailored suggestions — or browse every event.",
    es: "Añade tus intereses en tu perfil para recibir sugerencias a medida — o explora todos los eventos.",
  },
  "discover.empty.browse": {
    fr: "Explorer les événements",
    en: "Browse events",
    es: "Explorar eventos",
  },

  // --- My events ---
  "myEvents.title": { fr: "Tes", en: "Your", es: "Tus" },
  "myEvents.accent": { fr: "événements", en: "events", es: "eventos" },
  "myEvents.subtitle": {
    fr: "Tes inscriptions, et de quoi trouver ta prochaine sortie.",
    en: "Your bookings, and everything you need to find your next outing.",
    es: "Tus inscripciones y todo para encontrar tu próximo plan.",
  },
  "myEvents.tab.find": {
    fr: "Trouver des événements",
    en: "Find events",
    es: "Buscar eventos",
  },
  "myEvents.tab.mine": {
    fr: "Mes inscriptions",
    en: "My bookings",
    es: "Mis inscripciones",
  },
  "myEvents.upcoming": { fr: "À venir", en: "Upcoming", es: "Próximos" },
  "myEvents.past": {
    fr: "Événements passés",
    en: "Past events",
    es: "Eventos pasados",
  },
  "myEvents.pastHint": {
    fr: "Tes sorties déjà passées — c'est là que tu peux noter l'événement et retrouver tes rencontres.",
    en: "Outings you've already been to — rate them here and find the people you met.",
    es: "Tus planes ya pasados — aquí puedes valorarlos y encontrar a quienes conociste.",
  },
  "myEvents.paid": { fr: "Payé", en: "Paid", es: "Pagado" },
  "myEvents.attended": { fr: "présent ✓", en: "attended ✓", es: "asistió ✓" },
  "myEvents.matchable": {
    fr: "Apparaître dans la liste de rencontres",
    en: "Appear in the connections list",
    es: "Aparecer en la lista de encuentros",
  },
  "myEvents.matchableHint": {
    fr: "Après l'événement, les autres participant·es qui ont activé cette option pourront proposer de vous mettre en relation. Personne ne voit vos coordonnées tant que l'intérêt n'est pas réciproque.",
    en: "After the event, other attendees who turned this on can offer to connect. Nobody sees your contact details unless the interest is mutual.",
    es: "Tras el evento, otros asistentes que hayan activado esta opción podrán proponer conectar. Nadie ve tus datos de contacto salvo que el interés sea mutuo.",
  },
  "myEvents.empty.title": {
    fr: "Aucune inscription",
    en: "No bookings yet",
    es: "Sin inscripciones",
  },
  "myEvents.empty.detail": {
    fr: "Tes événements à venir et passés apparaîtront ici. Trouve ton premier événement dans l'onglet « Trouver des événements ».",
    en: "Your upcoming and past events will show up here. Find your first one in the “Find events” tab.",
    es: "Aquí aparecerán tus eventos próximos y pasados. Encuentra el primero en la pestaña «Buscar eventos».",
  },

  // --- Finder ---
  "finder.price": { fr: "Tarif", en: "Price", es: "Precio" },
  "finder.price.all": { fr: "Tous", en: "All", es: "Todos" },
  "finder.price.free": { fr: "Gratuit", en: "Free", es: "Gratis" },
  "finder.price.paid": { fr: "Payant", en: "Paid", es: "De pago" },
  "finder.category.all": { fr: "Toutes", en: "All", es: "Todas" },
  "finder.from": { fr: "À partir du", en: "From", es: "Desde el" },
  "finder.empty.title": {
    fr: "Aucun événement",
    en: "No events",
    es: "Sin eventos",
  },
  "finder.empty.detail": {
    fr: "Aucun événement ne correspond à ces filtres. Élargis ta recherche.",
    en: "No event matches these filters. Try widening your search.",
    es: "Ningún evento coincide con estos filtros. Amplía tu búsqueda.",
  },

  // --- Event form (partner + admin) ---
  "event.form.titlePlaceholder": {
    fr: "Titre de l'événement",
    en: "Event title",
    es: "Título del evento",
  },
  "event.form.venue": {
    fr: "Nom du lieu (ex. Café Riche)",
    en: "Venue name (e.g. Café Riche)",
    es: "Nombre del lugar (p. ej. Café Riche)",
  },
  "event.form.address": {
    fr: "Adresse complète (ex. 2 Place de la Comédie, Montpellier)",
    en: "Full address (e.g. 2 Place de la Comédie, Montpellier)",
    es: "Dirección completa (p. ej. 2 Place de la Comédie, Montpellier)",
  },
  "event.form.cover": {
    fr: "Image de couverture",
    en: "Cover image",
    es: "Imagen de portada",
  },
  "event.form.tags": {
    fr: "Mots-clés",
    en: "Keywords",
    es: "Palabras clave",
  },
  "event.form.tagsPlaceholder": {
    fr: "Ex. : coucher de soleil, pique-nique, chiens acceptés",
    en: "E.g. sunset, picnic, dogs welcome",
    es: "Ej.: atardecer, pícnic, perros bienvenidos",
  },
  "event.form.tagsHint": {
    fr: "Séparés par des virgules, 10 maximum. Ils aident les membres à trouver votre événement.",
    en: "Comma-separated, 10 at most. They help members find your event.",
    es: "Separadas por comas, 10 como máximo. Ayudan a los miembros a encontrar tu evento.",
  },
  "event.form.categories": {
    fr: "Catégories",
    en: "Categories",
    es: "Categorías",
  },
  "event.form.city": { fr: "Ville", en: "City", es: "Ciudad" },
  "event.form.capacity": { fr: "Capacité", en: "Capacity", es: "Aforo" },
  "event.form.dates": { fr: "Dates", en: "Dates", es: "Fechas" },
  "event.form.occurrences": {
    fr: "Dates (occurrences)",
    en: "Dates (occurrences)",
    es: "Fechas (ocurrencias)",
  },
  "event.form.customDates": {
    fr: "Dates personnalisées",
    en: "Custom dates",
    es: "Fechas personalizadas",
  },
  "event.form.start": { fr: "Début", en: "Start", es: "Inicio" },
  "event.form.end": { fr: "Heure de fin", en: "End time", es: "Hora de fin" },
  "event.form.removeDate": {
    fr: "Retirer cette date",
    en: "Remove this date",
    es: "Quitar esta fecha",
  },
  "event.form.recurrence": {
    fr: "Récurrence",
    en: "Recurrence",
    es: "Recurrencia",
  },
  "event.form.recurrence.none": { fr: "Aucune", en: "None", es: "Ninguna" },
  "event.form.recurrence.weekly": {
    fr: "Hebdomadaire",
    en: "Weekly",
    es: "Semanal",
  },
  "event.form.recurrence.monthly": {
    fr: "Mensuelle",
    en: "Monthly",
    es: "Mensual",
  },
  "event.form.free": { fr: "Gratuit", en: "Free", es: "Gratis" },
  "event.form.price": { fr: "Prix (€)", en: "Price (€)", es: "Precio (€)" },
  "event.form.presalePrice": {
    fr: "Prix prévente (€)",
    en: "Early-bird price (€)",
    es: "Precio de preventa (€)",
  },
  "event.form.presaleUntil": {
    fr: "Prévente jusqu'au",
    en: "Early bird until",
    es: "Preventa hasta el",
  },
  "event.form.err.presalePair": {
    fr: "Renseignez le prix prévente ET sa date de fin.",
    en: "Fill in both the early-bird price and its end date.",
    es: "Indica el precio de preventa Y su fecha de fin.",
  },
  "event.form.err.presaleCheaper": {
    fr: "Le prix prévente doit être inférieur au prix normal.",
    en: "The early-bird price must be lower than the standard price.",
    es: "El precio de preventa debe ser inferior al precio normal.",
  },
  "event.form.memberDiscount": {
    fr: "Réduction abonné·es (%)",
    en: "Member discount (%)",
    es: "Descuento para suscriptores (%)",
  },
  "event.form.featured": { fr: "À la une", en: "Featured", es: "Destacado" },
  "event.form.err.title": {
    fr: "Le titre est requis.",
    en: "A title is required.",
    es: "El título es obligatorio.",
  },
  "event.form.err.categories": {
    fr: "Sélectionne au moins une catégorie.",
    en: "Pick at least one category.",
    es: "Elige al menos una categoría.",
  },
  "event.form.err.futureDates": {
    fr: "Les dates doivent être dans le futur.",
    en: "Dates must be in the future.",
    es: "Las fechas deben ser futuras.",
  },
  "event.form.err.addedFutureDates": {
    fr: "Les dates ajoutées doivent être dans le futur.",
    en: "Added dates must be in the future.",
    es: "Las fechas añadidas deben ser futuras.",
  },
  "event.form.err.endBeforeStart": {
    fr: "L'heure de fin doit suivre l'heure de début.",
    en: "The end time must come after the start time.",
    es: "La hora de fin debe ser posterior a la de inicio.",
  },
  "event.form.err.keepOneDate": {
    fr: "Garde au moins une date.",
    en: "Keep at least one date.",
    es: "Conserva al menos una fecha.",
  },
  "event.form.err.addOneDate": {
    fr: "Ajoute au moins une date.",
    en: "Add at least one date.",
    es: "Añade al menos una fecha.",
  },
  "event.form.err.dateRequired": {
    fr: "La date est requise.",
    en: "A date is required.",
    es: "La fecha es obligatoria.",
  },
  "event.form.err.dateFuture": {
    fr: "La date doit être dans le futur.",
    en: "The date must be in the future.",
    es: "La fecha debe ser futura.",
  },
  "event.form.err.price": {
    fr: "Indique un prix supérieur à 0 €.",
    en: "Enter a price above €0.",
    es: "Indica un precio superior a 0 €.",
  },
  "event.form.noCategories": {
    fr: "Aucune catégorie disponible.",
    en: "No category available.",
    es: "No hay categorías disponibles.",
  },
  "event.form.noUpcomingDate": {
    fr: "Aucune date à venir pour cet événement.",
    en: "No upcoming date for this event.",
    es: "Este evento no tiene fechas próximas.",
  },
  "event.form.created": {
    fr: "Événement créé.",
    en: "Event created.",
    es: "Evento creado.",
  },
  "event.form.updated": {
    fr: "Événement mis à jour.",
    en: "Event updated.",
    es: "Evento actualizado.",
  },

  // --- Check-in (ADR-023) ---
  "checkin.title": { fr: "Check-in", en: "Check-in", es: "Check-in" },
  "checkin.attendedCount": {
    fr: "{attended}/{total} présent·es",
    en: "{attended}/{total} attended",
    es: "{attended}/{total} han asistido",
  },
  "checkin.registeredCount": {
    fr: "{count} inscrit·e|{count} inscrit·es",
    en: "{count} registered|{count} registered",
    es: "{count} inscrito|{count} inscritos",
  },
  "checkin.qrTitle": {
    fr: "QR de check-in — à afficher à l'entrée",
    en: "Check-in QR — display it at the door",
    es: "QR de check-in: muéstralo en la entrada",
  },
  "checkin.qrAlt": {
    fr: "QR de check-in",
    en: "Check-in QR",
    es: "QR de check-in",
  },
  "checkin.attendees": { fr: "Inscrit·es", en: "Registered", es: "Inscritos" },
  "checkin.empty.title": {
    fr: "Aucun·e inscrit·e",
    en: "Nobody registered",
    es: "Nadie inscrito",
  },
  "checkin.empty.detail": {
    fr: "Personne n'est encore inscrit·e à cette date. Le QR ci-dessus permet le check-in.",
    en: "Nobody has registered for this date yet. The QR above handles check-in.",
    es: "Todavía nadie se ha inscrito en esta fecha. El QR de arriba permite el check-in.",
  },
  "checkin.scan.invalidLink": {
    fr: "Lien de check-in invalide. Rescanne le QR affiché à l'entrée.",
    en: "Invalid check-in link. Scan the QR at the door again.",
    es: "Enlace de check-in no válido. Vuelve a escanear el QR de la entrada.",
  },
  "checkin.scan.signIn": {
    fr: "Connecte-toi pour valider ta présence.",
    en: "Sign in to confirm you're here.",
    es: "Inicia sesión para confirmar tu asistencia.",
  },
  "checkin.scan.done": {
    fr: "Check-in confirmé. Bon événement !",
    en: "Checked in. Enjoy the event!",
    es: "Check-in confirmado. ¡Que disfrutes del evento!",
  },
  "checkin.scan.working": {
    fr: "Validation…",
    en: "Checking you in…",
    es: "Validando…",
  },
  "checkin.present": { fr: "Présent·e", en: "Attended", es: "Asistió" },
  "checkin.absent": { fr: "Absent·e", en: "No-show", es: "No asistió" },
  "checkin.reload": { fr: "Recharger", en: "Reload", es: "Recargar" },
  "checkin.free": { fr: "Gratuit", en: "Free", es: "Gratis" },
  "checkin.paid": { fr: "Payé", en: "Paid", es: "Pagado" },
  "checkin.methodManual": { fr: "manuel", en: "manual", es: "manual" },
  "checkin.startMatching": {
    fr: "Lancer les rencontres",
    en: "Start the connections",
    es: "Lanzar los encuentros",
  },
  "checkin.prompted": {
    fr: "{count} participant·e prévenu·e|{count} participant·es prévenu·es",
    en: "{count} attendee notified|{count} attendees notified",
    es: "{count} asistente avisado|{count} asistentes avisados",
  },
  "checkin.cancelDate": {
    fr: "Annuler cette date",
    en: "Cancel this date",
    es: "Cancelar esta fecha",
  },
  "checkin.cancelDate.title": {
    fr: "Annuler définitivement cette date ?",
    en: "Permanently cancel this date?",
    es: "¿Cancelar definitivamente esta fecha?",
  },
  "checkin.cancelDate.detail": {
    fr: "Les inscrit·es sont prévenu·es par email et les billets payés passent en remboursables. L'événement et ses autres dates ne bougent pas.",
    en: "Attendees are emailed and paid tickets become refundable. The event and its other dates are untouched.",
    es: "Se avisa por correo a los inscritos y las entradas pagadas pasan a ser reembolsables. El evento y sus otras fechas no cambian.",
  },
  "checkin.cancelled": {
    fr: "Date annulée — {count} personne prévenue.|Date annulée — {count} personnes prévenues.",
    en: "Date cancelled — {count} person notified.|Date cancelled — {count} people notified.",
    es: "Fecha cancelada: {count} persona avisada.|Fecha cancelada: {count} personas avisadas.",
  },

  // --- Danger zone (ADR-073) ---
  "event.archive.title": {
    fr: "Archiver cet événement ?",
    en: "Archive this event?",
    es: "¿Archivar este evento?",
  },
  "event.archive.detail": {
    fr: "Il disparaît de l'app mais reste conservé. S'il est payant, toutes ses dates sont annulées et les inscrit·es payant·es sont remboursé·es — chacun·e reçoit un email.",
    en: "It disappears from the app but is kept. If it's paid, every date is cancelled and paying attendees are refunded — each one gets an email.",
    es: "Desaparece de la app pero se conserva. Si es de pago, se cancelan todas sus fechas y se reembolsa a los inscritos, que reciben un correo.",
  },
  "event.archived.toast": {
    fr: "Événement archivé.",
    en: "Event archived.",
    es: "Evento archivado.",
  },
  "event.delete.title": {
    fr: "Supprimer cet événement ?",
    en: "Delete this event?",
    es: "¿Eliminar este evento?",
  },
  "event.delete.detail": {
    fr: "Suppression définitive, possible uniquement si personne ne s'est inscrit. Sinon, archivez-le.",
    en: "Permanent deletion, only possible if nobody has registered. Otherwise archive it.",
    es: "Eliminación definitiva, solo posible si nadie se ha inscrito. Si no, archívalo.",
  },
  "event.deleted.toast": {
    fr: "Événement supprimé.",
    en: "Event deleted.",
    es: "Evento eliminado.",
  },

  // --- Translations editor (ADR-022) ---
  "translations.title": {
    fr: "Traductions",
    en: "Translations",
    es: "Traducciones",
  },
  "translations.detail": {
    fr: "Traduit automatiquement depuis le {language}. Corrige une traduction imparfaite : ta version remplace celle de la machine et n'est plus écrasée.",
    en: "Machine-translated from {language}. Fix an imperfect translation: your version replaces the machine's and is never overwritten.",
    es: "Traducido automáticamente desde el {language}. Corrige una traducción imperfecta: tu versión sustituye a la de la máquina y ya no se sobrescribe.",
  },
  "translations.human": {
    fr: "corrigé à la main",
    en: "edited by hand",
    es: "corregido a mano",
  },
  "translations.saved": {
    fr: "Traduction enregistrée.",
    en: "Translation saved.",
    es: "Traducción guardada.",
  },

  // --- Detail ---
  "event.detail.back": {
    fr: "← Découvrir",
    en: "← Discover",
    es: "← Descubrir",
  },
  "event.detail.noDescription": {
    fr: "L'organisateur n'a pas encore décrit cet événement.",
    en: "The organizer hasn't described this event yet.",
    es: "El organizador aún no ha descrito este evento.",
  },
  "event.detail.dates": { fr: "Dates", en: "Dates", es: "Fechas" },
  "event.detail.connections": {
    fr: "{count} inscrit·e · les rencontres s'ouvrent après l'événement|{count} inscrit·es · les rencontres s'ouvrent après l'événement",
    en: "{count} person registered · connections open after the event|{count} people registered · connections open after the event",
    es: "{count} inscrito · los encuentros se abren tras el evento|{count} inscritos · los encuentros se abren tras el evento",
  },
  "event.detail.soldOut": { fr: "Complet", en: "Sold out", es: "Completo" },
  "event.detail.unlimitedSeats": {
    fr: "Places illimitées",
    en: "Unlimited seats",
    es: "Plazas ilimitadas",
  },
  "event.detail.noUpcoming": {
    fr: "Plus aucune date à venir pour cet événement.",
    en: "No upcoming dates left for this event.",
    es: "Ya no quedan fechas próximas para este evento.",
  },
  "event.detail.registerOnOrganizer": {
    fr: "S'inscrire sur le site de l'organisateur",
    en: "Register on the organizer's site",
    es: "Inscribirse en la web del organizador",
  },
  "event.detail.viewOnOrganizer": {
    fr: "Voir l'événement sur le site de l'organisateur",
    en: "See the event on the organizer's site",
    es: "Ver el evento en la web del organizador",
  },
  "event.detail.enlargePhoto": {
    fr: "Agrandir la photo",
    en: "Enlarge the photo",
    es: "Ampliar la foto",
  },
  "photo.previous": {
    fr: "Photo précédente",
    en: "Previous photo",
    es: "Foto anterior",
  },
  "photo.next": {
    fr: "Photo suivante",
    en: "Next photo",
    es: "Foto siguiente",
  },
  "event.detail.viewPhoto": {
    fr: "Voir la photo {n}",
    en: "View photo {n}",
    es: "Ver la foto {n}",
  },
  "event.detail.organizerSpeaks": {
    fr: "Organisateur parlant {languages}",
    en: "Organizer speaks {languages}",
    es: "El organizador habla {languages}",
  },
  "event.detail.matchableForDate": {
    fr: "Apparaître dans la liste de rencontres pour cette date",
    en: "Appear in the connections list for this date",
    es: "Aparecer en la lista de encuentros para esta fecha",
  },
  "event.detail.notFound": {
    fr: "Événement introuvable.",
    en: "Event not found.",
    es: "Evento no encontrado.",
  },
  "event.detail.sourceNotice": {
    fr: "Cet événement est organisé par un tiers. Les informations (horaires, tarifs, annulation) font foi sur la page de l'organisateur.",
    en: "This event is run by a third party. Times, prices and cancellations are authoritative on the organizer's page.",
    es: "Este evento lo organiza un tercero. Los horarios, precios y cancelaciones son los de la página del organizador.",
  },
} satisfies Messages;
