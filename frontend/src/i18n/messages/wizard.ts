import type { Messages } from "../types";

/** The offer wizard (ADR-102): one five-step path for every kind of offer, partner and admin. */
export const wizard = {
  "wizard.title": {
    fr: "Créer une offre",
    en: "Create an offer",
    es: "Crear una oferta",
  },
  "wizard.subtitle": {
    fr: "Proposez un événement, un cours, un service ou un produit aux nouveaux arrivants.",
    en: "Offer an event, a class, a service or a product to newcomers.",
    es: "Propón un evento, un curso, un servicio o un producto a los recién llegados.",
  },
  "wizard.drafts": {
    fr: "Reprendre un brouillon",
    en: "Resume a draft",
    es: "Retomar un borrador",
  },
  "wizard.untitled": {
    fr: "Sans titre",
    en: "Untitled",
    es: "Sin título",
  },
  "wizard.deleteDraft": {
    fr: "Supprimer le brouillon",
    en: "Delete draft",
    es: "Eliminar borrador",
  },
  "wizard.publishAs": {
    fr: "Publier pour",
    en: "Publish for",
    es: "Publicar para",
  },
  "wizard.newHere": { fr: "New Here", en: "New Here", es: "New Here" },
  "wizard.saved": {
    fr: "Brouillon enregistré automatiquement à {time}",
    en: "Draft saved automatically at {time}",
    es: "Borrador guardado automáticamente a las {time}",
  },
  "wizard.saving": {
    fr: "Enregistrement…",
    en: "Saving…",
    es: "Guardando…",
  },

  // steps
  "wizard.step.type": { fr: "Type", en: "Type", es: "Tipo" },
  "wizard.step.essentials": {
    fr: "Essentiel",
    en: "Essentials",
    es: "Lo esencial",
  },
  "wizard.step.price": { fr: "Prix", en: "Price", es: "Precio" },
  "wizard.step.details": { fr: "Détails", en: "Details", es: "Detalles" },
  "wizard.step.publish": { fr: "Publier", en: "Publish", es: "Publicar" },
  "wizard.back": { fr: "Retour", en: "Back", es: "Atrás" },
  "wizard.continue": { fr: "Continuer", en: "Continue", es: "Continuar" },

  // step 1
  "wizard.type.heading": {
    fr: "Que voulez-vous proposer ?",
    en: "What would you like to offer?",
    es: "¿Qué quieres proponer?",
  },
  "wizard.type.lead": {
    fr: "Choisissez le type d'offre : seuls les champs utiles s'afficheront ensuite.",
    en: "Pick the kind of offer: only the relevant fields will follow.",
    es: "Elige el tipo de oferta: solo se mostrarán los campos útiles.",
  },
  "wizard.kind.event": { fr: "Événement", en: "Event", es: "Evento" },
  "wizard.kind.event.ex": {
    fr: "Une soirée, une visite, un pique-nique",
    en: "An evening, a tour, a picnic",
    es: "Una velada, una visita, un pícnic",
  },
  "wizard.kind.course": {
    fr: "Atelier ou cours",
    en: "Workshop or class",
    es: "Taller o curso",
  },
  "wizard.kind.course.ex": {
    fr: "Cours de français, atelier cuisine",
    en: "French class, cooking workshop",
    es: "Clase de francés, taller de cocina",
  },
  "wizard.kind.service": { fr: "Service", en: "Service", es: "Servicio" },
  "wizard.kind.service.ex": {
    fr: "Aide aux démarches, conseil, accompagnement",
    en: "Help with paperwork, advice, support",
    es: "Ayuda con trámites, asesoría, acompañamiento",
  },
  "wizard.kind.product": { fr: "Produit", en: "Product", es: "Producto" },
  "wizard.kind.product.ex": {
    fr: "T-shirt, guide, panier local",
    en: "T-shirt, guide, local basket",
    es: "Camiseta, guía, cesta local",
  },
  "wizard.kind.deal": { fr: "Bon plan", en: "Deal", es: "Chollo" },
  "wizard.kind.deal.ex": {
    fr: "-10 % sur présentation de l'app",
    en: "10% off when showing the app",
    es: "-10 % mostrando la app",
  },
  "wizard.cta.event": { fr: "Réserver", en: "Book", es: "Reservar" },
  "wizard.cta.course": { fr: "S'inscrire", en: "Sign up", es: "Inscribirse" },
  "wizard.cta.service": { fr: "Demander", en: "Request", es: "Solicitar" },
  "wizard.cta.product": { fr: "Commander", en: "Order", es: "Pedir" },
  "wizard.cta.deal": {
    fr: "Voir le code",
    en: "See the code",
    es: "Ver el código",
  },

  // step 2
  "wizard.ess.heading": {
    fr: "L'essentiel",
    en: "The essentials",
    es: "Lo esencial",
  },
  "wizard.ess.lead": {
    fr: "Ce que le nouvel arrivant lit en premier.",
    en: "What newcomers read first.",
    es: "Lo primero que lee el recién llegado.",
  },
  "wizard.ess.title": {
    fr: "Titre (60 caractères max.)",
    en: "Title (60 characters max.)",
    es: "Título (60 caracteres máx.)",
  },
  "wizard.ess.photo": {
    fr: "Photo (recommandée)",
    en: "Photo (recommended)",
    es: "Foto (recomendada)",
  },
  "wizard.ess.help": {
    fr: "Besoin d'aide pour la description ?",
    en: "Need help with the description?",
    es: "¿Necesitas ayuda con la descripción?",
  },
  "wizard.ess.helpPlaceholder": {
    fr: "Mots-clés, ex. : français oral, débutants",
    en: "Keywords, e.g. spoken French, beginners",
    es: "Palabras clave, ej.: francés oral, principiantes",
  },
  "wizard.ess.suggest": {
    fr: "Proposer un texte",
    en: "Suggest a text",
    es: "Proponer un texto",
  },
  "wizard.ess.translate": {
    fr: "Traduire en anglais et espagnol",
    en: "Translate to English and Spanish",
    es: "Traducir al inglés y al español",
  },
  "wizard.ess.description": {
    fr: "Description",
    en: "Description",
    es: "Descripción",
  },
  "wizard.ess.toReview": {
    fr: "(traduction à relire)",
    en: "(translation to review)",
    es: "(traducción por revisar)",
  },
  "wizard.ess.noteFr": {
    fr: "Les versions anglaise et espagnole sont proposées automatiquement : vous n'avez qu'à les relire.",
    en: "English and Spanish versions are suggested automatically: just review them.",
    es: "Las versiones en inglés y español se proponen automáticamente: solo tienes que revisarlas.",
  },
  "wizard.ess.noteOther": {
    fr: "Relisez la traduction : vous restez libre de la modifier.",
    en: "Review the translation: you are free to change it.",
    es: "Revisa la traducción: puedes modificarla libremente.",
  },
  "wizard.ess.keywords": {
    fr: "Ces mots-clés deviennent aussi les mots-clés de l'offre.",
    en: "These keywords also become the offer's keywords.",
    es: "Estas palabras clave también serán las de la oferta.",
  },

  // step 3
  "wizard.price.heading": {
    fr: "Prix et paiement",
    en: "Price and payment",
    es: "Precio y pago",
  },
  "wizard.price.lead": {
    fr: "Le prix affiché est celui que paie le nouvel arrivant.",
    en: "The price shown is what the newcomer pays.",
    es: "El precio mostrado es el que paga el recién llegado.",
  },
  "wizard.price.dealHeading": {
    fr: "La réduction",
    en: "The discount",
    es: "El descuento",
  },
  "wizard.price.dealLead": {
    fr: "Indiquez l'avantage offert aux membres.",
    en: "Say what members get.",
    es: "Indica la ventaja ofrecida a los miembros.",
  },
  "wizard.price.discount": {
    fr: "Avantage",
    en: "Benefit",
    es: "Ventaja",
  },
  "wizard.price.discountPlaceholder": {
    fr: "Ex. : -10 % sur l'addition",
    en: "E.g. 10% off the bill",
    es: "Ej.: -10 % en la cuenta",
  },
  "wizard.pay.free": { fr: "Gratuit", en: "Free", es: "Gratis" },
  "wizard.pay.free.hint": {
    fr: "Inscription dans l'app, sans paiement",
    en: "Sign up in the app, no payment",
    es: "Inscripción en la app, sin pago",
  },
  "wizard.pay.app": {
    fr: "Payant dans l'app",
    en: "Paid in the app",
    es: "De pago en la app",
  },
  "wizard.pay.app.hint": {
    fr: "Paiement sécurisé, versé sur votre compte",
    en: "Secure payment, paid out to your account",
    es: "Pago seguro, abonado en tu cuenta",
  },
  "wizard.pay.onsite": {
    fr: "Payable sur place",
    en: "Pay on site",
    es: "Pago en el lugar",
  },
  "wizard.pay.onsite.hint": {
    fr: "L'app réserve, vous encaissez vous-même",
    en: "The app books, you collect the payment",
    es: "La app reserva, tú cobras",
  },
  "wizard.price.amount": {
    fr: "Prix TTC",
    en: "Price incl. VAT",
    es: "Precio IVA incl.",
  },
  "wizard.price.amountPerItem": {
    fr: "Prix TTC par article",
    en: "Price incl. VAT per item",
    es: "Precio IVA incl. por artículo",
  },
  "wizard.price.rangeMax": {
    fr: "Jusqu'à (facultatif, fourchette indicative)",
    en: "Up to (optional, indicative range)",
    es: "Hasta (opcional, rango orientativo)",
  },
  "wizard.vat.line": {
    fr: "TVA : {rate}",
    en: "VAT: {rate}",
    es: "IVA: {rate}",
  },
  "wizard.vat.fromProfile": {
    fr: "(selon votre profil)",
    en: "(from your profile)",
    es: "(según tu perfil)",
  },
  "wizard.vat.forOffer": {
    fr: "(pour cette offre)",
    en: "(for this offer)",
    es: "(para esta oferta)",
  },
  "wizard.vat.override": {
    fr: "Modifier pour cette offre",
    en: "Change for this offer",
    es: "Cambiar para esta oferta",
  },
  "wizard.vat.reset": {
    fr: "Revenir au profil",
    en: "Back to profile",
    es: "Volver al perfil",
  },
  "wizard.vat.select": {
    fr: "Traitement TVA de cette offre",
    en: "VAT treatment for this offer",
    es: "Tratamiento del IVA de esta oferta",
  },
  "wizard.vat.responsible": {
    fr: "Vous restez responsable du traitement indiqué.",
    en: "You remain responsible for the treatment stated.",
    es: "Sigues siendo responsable del tratamiento indicado.",
  },
  "wizard.vat.none": {
    fr: "non applicable",
    en: "not applicable",
    es: "no aplicable",
  },
  "wizard.vat.noneLong": {
    fr: "Non applicable (franchise)",
    en: "Not applicable (exemption threshold)",
    es: "No aplicable (franquicia)",
  },
  "wizard.vat.exonere": { fr: "exonérée", en: "exempt", es: "exento" },
  "wizard.vat.standard": {
    fr: "selon le taux de l'offre",
    en: "at the offer's rate",
    es: "según el tipo de la oferta",
  },
  "wizard.calc.client": {
    fr: "Prix payé par le client",
    en: "Price paid by the customer",
    es: "Precio pagado por el cliente",
  },
  "wizard.calc.commission": {
    fr: "Commission New Here ({rate} % HT, soit {ttc} % TTC)",
    en: "New Here commission ({rate}% excl. VAT, i.e. {ttc}% incl. VAT)",
    es: "Comisión New Here ({rate} % sin IVA, es decir {ttc} % con IVA)",
  },
  "wizard.calc.you": {
    fr: "Vous recevez",
    en: "You receive",
    es: "Recibes",
  },
  "wizard.tariffs.title": {
    fr: "Tarifs supplémentaires",
    en: "Additional prices",
    es: "Tarifas adicionales",
  },
  "wizard.tariffs.hint": {
    fr: "Prévente, last minute… Pendant sa période, le tarif le moins cher s'applique ; sinon, le prix ci-dessus.",
    en: "Early bird, last minute… During its window the cheapest price applies; otherwise, the price above.",
    es: "Preventa, última hora… Durante su periodo se aplica la tarifa más barata; si no, el precio de arriba.",
  },
  "wizard.tariffs.name": {
    fr: "Nom du tarif",
    en: "Price name",
    es: "Nombre de la tarifa",
  },
  "wizard.tariffs.namePlaceholder": {
    fr: "Prévente",
    en: "Early bird",
    es: "Preventa",
  },
  "wizard.tariffs.price": { fr: "Prix", en: "Price", es: "Precio" },
  "wizard.tariffs.from": { fr: "Du", en: "From", es: "Desde" },
  "wizard.tariffs.to": { fr: "Au", en: "To", es: "Hasta" },
  "wizard.tariffs.add": {
    fr: "+ Ajouter un tarif",
    en: "+ Add a price",
    es: "+ Añadir una tarifa",
  },
  "wizard.remove": { fr: "Supprimer", en: "Remove", es: "Eliminar" },

  // step 4
  "wizard.det.heading": {
    fr: "Les détails",
    en: "The details",
    es: "Los detalles",
  },
  "wizard.det.lead": {
    fr: "Adaptés au type « {kind} ». Adresse et contact viennent de votre profil.",
    en: "Tailored to “{kind}”. Address and contact come from your profile.",
    es: "Adaptados al tipo «{kind}». La dirección y el contacto vienen de tu perfil.",
  },
  "wizard.det.date": { fr: "Date", en: "Date", es: "Fecha" },
  "wizard.det.firstSession": {
    fr: "Première séance",
    en: "First session",
    es: "Primera sesión",
  },
  "wizard.det.time": { fr: "Heure", en: "Time", es: "Hora" },
  "wizard.det.place": { fr: "Lieu", en: "Place", es: "Lugar" },
  "wizard.det.address": {
    fr: "Adresse",
    en: "Address",
    es: "Dirección",
  },
  "wizard.det.addressIfOnsite": {
    fr: "Adresse (si sur place)",
    en: "Address (if on site)",
    es: "Dirección (si es presencial)",
  },
  "wizard.det.seats": { fr: "Places", en: "Seats", es: "Plazas" },
  "wizard.det.recurrence": {
    fr: "Fréquence",
    en: "Frequency",
    es: "Frecuencia",
  },
  "wizard.rec.once": {
    fr: "Une seule fois",
    en: "Once",
    es: "Una sola vez",
  },
  "wizard.rec.week": {
    fr: "Chaque semaine",
    en: "Every week",
    es: "Cada semana",
  },
  "wizard.rec.month": {
    fr: "Chaque mois",
    en: "Every month",
    es: "Cada mes",
  },
  "wizard.det.category": {
    fr: "Catégorie",
    en: "Category",
    es: "Categoría",
  },
  "wizard.det.sessions": {
    fr: "Nombre de séances",
    en: "Number of sessions",
    es: "Número de sesiones",
  },
  "wizard.det.level": { fr: "Niveau", en: "Level", es: "Nivel" },
  "wizard.level.beginner": {
    fr: "Débutant",
    en: "Beginner",
    es: "Principiante",
  },
  "wizard.level.intermediate": {
    fr: "Intermédiaire",
    en: "Intermediate",
    es: "Intermedio",
  },
  "wizard.level.advanced": {
    fr: "Avancé",
    en: "Advanced",
    es: "Avanzado",
  },
  "wizard.level.all": {
    fr: "Tous niveaux",
    en: "All levels",
    es: "Todos los niveles",
  },
  "wizard.det.courseLanguage": {
    fr: "Langue du cours",
    en: "Class language",
    es: "Idioma del curso",
  },
  "wizard.det.mode": { fr: "Où", en: "Where", es: "Dónde" },
  "wizard.mode.onsite": {
    fr: "Sur place",
    en: "On site",
    es: "Presencial",
  },
  "wizard.mode.visio": {
    fr: "En visio",
    en: "Video call",
    es: "Por videollamada",
  },
  "wizard.mode.home": {
    fr: "À domicile",
    en: "At home",
    es: "A domicilio",
  },
  "wizard.det.duration": {
    fr: "Durée (minutes)",
    en: "Duration (minutes)",
    es: "Duración (minutos)",
  },
  "wizard.det.variants": {
    fr: "Tailles ou variantes et stock",
    en: "Sizes or variants and stock",
    es: "Tallas o variantes y stock",
  },
  "wizard.det.variant": {
    fr: "Variante {n}",
    en: "Variant {n}",
    es: "Variante {n}",
  },
  "wizard.det.stock": {
    fr: "Stock variante {n}",
    en: "Stock variant {n}",
    es: "Stock variante {n}",
  },
  "wizard.det.addVariant": {
    fr: "+ Ajouter une variante",
    en: "+ Add a variant",
    es: "+ Añadir una variante",
  },
  "wizard.det.delivery": {
    fr: "Remise au client",
    en: "Handover",
    es: "Entrega al cliente",
  },
  "wizard.delivery.pickup": {
    fr: "Retrait au local",
    en: "Pick-up on site",
    es: "Recogida en el local",
  },
  "wizard.delivery.event": {
    fr: "Remise lors d'un événement",
    en: "Handed over at an event",
    es: "Entrega en un evento",
  },
  "wizard.delivery.post": {
    fr: "Envoi postal",
    en: "By post",
    es: "Envío postal",
  },
  "wizard.det.conditions": {
    fr: "Conditions",
    en: "Conditions",
    es: "Condiciones",
  },
  "wizard.det.conditionsPlaceholder": {
    fr: "Ex. : valable du lundi au jeudi, hors boissons",
    en: "E.g. Monday to Thursday, drinks excluded",
    es: "Ej.: de lunes a jueves, bebidas excluidas",
  },
  "wizard.det.validUntil": {
    fr: "Valable jusqu'au",
    en: "Valid until",
    es: "Válido hasta",
  },

  // step 5
  "wizard.pub.heading": {
    fr: "Prêt à publier ?",
    en: "Ready to publish?",
    es: "¿Listo para publicar?",
  },
  "wizard.pub.lead": {
    fr: "{n}/{total} éléments complétés. Rien n'est bloquant, mais une offre complète attire davantage.",
    en: "{n}/{total} items done. Nothing blocks you, but a complete offer attracts more people.",
    es: "{n}/{total} elementos completados. Nada es obligatorio, pero una oferta completa atrae más.",
  },
  "wizard.check.title": {
    fr: "Un titre clair",
    en: "A clear title",
    es: "Un título claro",
  },
  "wizard.check.photo": {
    fr: "Une photo (les offres illustrées sont plus visibles)",
    en: "A photo (illustrated offers stand out)",
    es: "Una foto (las ofertas con imagen destacan más)",
  },
  "wizard.check.description": {
    fr: "Une description d'au moins quelques lignes",
    en: "A description of at least a few lines",
    es: "Una descripción de al menos unas líneas",
  },
  "wizard.check.translations": {
    fr: "Versions anglaise et espagnole relues",
    en: "English and Spanish versions reviewed",
    es: "Versiones en inglés y español revisadas",
  },
  "wizard.check.price": {
    fr: "Un prix indiqué",
    en: "A price",
    es: "Un precio indicado",
  },
  "wizard.check.discount": {
    fr: "L'avantage précisé",
    en: "The benefit stated",
    es: "La ventaja indicada",
  },
  "wizard.check.practical": {
    fr: "Les informations pratiques",
    en: "The practical information",
    es: "La información práctica",
  },
  "wizard.pub.attest": {
    fr: "Je confirme",
    en: "I confirm",
    es: "Confirmo",
  },
  "wizard.pub.attestDetail": {
    fr: "que les informations de cette offre sont exactes, y compris le traitement de la TVA.",
    en: "that this offer's information is accurate, VAT treatment included.",
    es: "que la información de esta oferta es exacta, incluido el tratamiento del IVA.",
  },
  "wizard.pub.submit": {
    fr: "Envoyer en relecture",
    en: "Send for review",
    es: "Enviar a revisión",
  },
  "wizard.pub.publish": {
    fr: "Publier",
    en: "Publish",
    es: "Publicar",
  },
  "wizard.pub.missing": {
    fr: "Il manque encore : {fields}",
    en: "Still missing: {fields}",
    es: "Todavía falta: {fields}",
  },
  "wizard.sent.heading": {
    fr: "Offre envoyée en relecture",
    en: "Offer sent for review",
    es: "Oferta enviada a revisión",
  },
  "wizard.sent.lead": {
    fr: "L'équipe New Here vérifie votre offre, en général sous 48 h. Vous recevrez un email dès sa publication.",
    en: "The New Here team checks your offer, usually within 48 h. You'll get an email as soon as it's live.",
    es: "El equipo de New Here revisa tu oferta, normalmente en 48 h. Recibirás un correo en cuanto se publique.",
  },
  "wizard.published.heading": {
    fr: "Offre publiée",
    en: "Offer published",
    es: "Oferta publicada",
  },
  "wizard.published.lead": {
    fr: "Elle est visible dès maintenant par les membres.",
    en: "Members can see it right now.",
    es: "Los miembros ya pueden verla.",
  },
  "wizard.status.draft": {
    fr: "Brouillon",
    en: "Draft",
    es: "Borrador",
  },
  "wizard.status.review": {
    fr: "En relecture",
    en: "In review",
    es: "En revisión",
  },
  "wizard.status.published": {
    fr: "Publiée",
    en: "Published",
    es: "Publicada",
  },
  "wizard.duplicate": {
    fr: "Dupliquer cette offre",
    en: "Duplicate this offer",
    es: "Duplicar esta oferta",
  },
  "wizard.another": {
    fr: "Créer une autre offre",
    en: "Create another offer",
    es: "Crear otra oferta",
  },
  "wizard.duplicateHint": {
    fr: "Dupliquer reprend tout le contenu : pratique pour la prochaine séance ou un autre produit.",
    en: "Duplicating keeps all the content: handy for the next session or another product.",
    es: "Duplicar conserva todo el contenido: útil para la próxima sesión u otro producto.",
  },

  // preview
  "wizard.preview.heading": {
    fr: "Aperçu en direct, tel qu'un nouvel arrivant le verra",
    en: "Live preview, as a newcomer will see it",
    es: "Vista previa en directo, tal como la verá un recién llegado",
  },
  "wizard.preview.title": {
    fr: "Titre de votre offre",
    en: "Your offer's title",
    es: "Título de tu oferta",
  },
  "wizard.preview.pickType": {
    fr: "Choisissez un type d'offre",
    en: "Pick a kind of offer",
    es: "Elige un tipo de oferta",
  },
  "wizard.preview.description": {
    fr: "La description apparaîtra ici.",
    en: "The description will appear here.",
    es: "La descripción aparecerá aquí.",
  },
  "wizard.preview.price": { fr: "Prix", en: "Price", es: "Precio" },
  "wizard.preview.onsite": {
    fr: "sur place",
    en: "on site",
    es: "en el lugar",
  },
  "wizard.preview.memberBenefit": {
    fr: "Avantage membre",
    en: "Member benefit",
    es: "Ventaja para miembros",
  },
  "wizard.preview.sessions": {
    fr: "{n} séances",
    en: "{n} sessions",
    es: "{n} sesiones",
  },
  "wizard.preview.seats": {
    fr: "{n} places",
    en: "{n} seats",
    es: "{n} plazas",
  },
  "wizard.preview.until": {
    fr: "Jusqu'au {date}",
    en: "Until {date}",
    es: "Hasta el {date}",
  },
  "wizard.preview.range": {
    fr: "{min} à {max}",
    en: "{min} to {max}",
    es: "{min} a {max}",
  },
  "wizard.profile.heading": {
    fr: "Votre profil partenaire (repris automatiquement)",
    en: "Your partner profile (used automatically)",
    es: "Tu perfil de socio (se usa automáticamente)",
  },
  "wizard.profile.address": {
    fr: "Adresse",
    en: "Address",
    es: "Dirección",
  },
  "wizard.profile.vat": { fr: "TVA", en: "VAT", es: "IVA" },
  "wizard.profile.contact": {
    fr: "Contact",
    en: "Contact",
    es: "Contacto",
  },
  "wizard.profile.languages": {
    fr: "Langues",
    en: "Languages",
    es: "Idiomas",
  },
  "wizard.regime.assujetti": {
    fr: "Assujetti à la TVA",
    en: "VAT registered",
    es: "Sujeto a IVA",
  },
  "wizard.regime.franchise": {
    fr: "Non applicable (art. 293 B du CGI)",
    en: "Not applicable (French VAT exemption threshold)",
    es: "No aplicable (franquicia del IVA)",
  },
  "wizard.regime.exonere": {
    fr: "Exonéré de TVA",
    en: "VAT exempt",
    es: "Exento de IVA",
  },

  // partner profile fields
  "wizard.legalForm": {
    fr: "Forme juridique",
    en: "Legal form",
    es: "Forma jurídica",
  },
  "wizard.vatRegime": {
    fr: "Régime de TVA",
    en: "VAT regime",
    es: "Régimen de IVA",
  },
  "wizard.form.association": {
    fr: "Association",
    en: "Non-profit",
    es: "Asociación",
  },
  "wizard.form.micro_entreprise": {
    fr: "Micro-entreprise",
    en: "Sole trader",
    es: "Autónomo",
  },
  "wizard.form.societe": { fr: "Société", en: "Company", es: "Empresa" },
  "wizard.form.collectivite": {
    fr: "Collectivité",
    en: "Public body",
    es: "Entidad pública",
  },
  "wizard.form.particulier_connector": {
    fr: "Particulier (City Connector)",
    en: "Individual (City Connector)",
    es: "Particular (City Connector)",
  },
} satisfies Messages;
