import type { Messages } from "../types";

/** Beta (ADR-090): landing, intake questionnaire, plans, Premium teasers, profile situation. */
export const beta = {
  // ---- landing ----
  "beta.home.eyebrow": {
    fr: "Montpellier · Version Beta",
    en: "Montpellier · Beta version",
    es: "Montpellier · Versión Beta",
  },
  "beta.home.title": {
    fr: "Rejoignez nos Beta Testeurs",
    en: "Join our Beta Testers",
    es: "Únete a nuestros Beta Testers",
  },
  "beta.home.sub": {
    fr: "Testez en avant-première l'application New Here : événements, rencontres et bons plans pour se sentir chez soi à Montpellier dès le premier jour. Vos retours façonnent la suite.",
    en: "Be the first to try the New Here app: events, people and local deals to feel at home in Montpellier from day one. Your feedback shapes what comes next.",
    es: "Prueba en primicia la app New Here: eventos, encuentros y buenos planes para sentirte en casa en Montpellier desde el primer día. Tus comentarios dan forma a lo que viene.",
  },
  "beta.home.join": {
    fr: "Créer mon compte testeur",
    en: "Create my tester account",
    es: "Crear mi cuenta de tester",
  },
  "beta.home.signin": {
    fr: "Se connecter",
    en: "Sign in",
    es: "Iniciar sesión",
  },
  "beta.home.b1": {
    fr: "Gratuit pendant la Beta",
    en: "Free during the Beta",
    es: "Gratis durante la Beta",
  },
  "beta.home.b2": {
    fr: "Questionnaire de 3 minutes",
    en: "3-minute questionnaire",
    es: "Cuestionario de 3 minutos",
  },
  "beta.home.b3": {
    fr: "Français · English · Español",
    en: "Français · English · Español",
    es: "Français · English · Español",
  },

  // ---- sign-up steps ----
  "beta.signup.step": {
    fr: "Étape {current} sur {total}",
    en: "Step {current} of {total}",
    es: "Paso {current} de {total}",
  },
  "beta.signup.surveyTitle": {
    fr: "Faisons connaissance",
    en: "Let's get to know you",
    es: "Conozcámonos",
  },
  "beta.signup.surveyIntro": {
    fr: "Ce questionnaire n'existe que pendant la Beta : il nous aide à relier vos retours à votre parcours. Seule l'équipe New Here y a accès.",
    en: "This questionnaire only exists during the Beta: it helps us tie your feedback to your journey. Only the New Here team can see it.",
    es: "Este cuestionario solo existe durante la Beta: nos ayuda a relacionar tus comentarios con tu recorrido. Solo el equipo de New Here lo ve.",
  },
  "beta.signup.languageTitle": {
    fr: "Votre langue",
    en: "Your language",
    es: "Tu idioma",
  },
  "beta.signup.languageIntro": {
    fr: "L'application, les événements et les notifications vous seront présentés dans cette langue. Vous pourrez la changer plus tard depuis votre profil.",
    en: "The app, events and notifications will be shown in this language. You can change it later from your profile.",
    es: "La app, los eventos y las notificaciones se mostrarán en este idioma. Podrás cambiarlo más tarde desde tu perfil.",
  },
  "beta.signup.accountTitle": {
    fr: "Créez votre compte",
    en: "Create your account",
    es: "Crea tu cuenta",
  },
  "beta.signup.next": { fr: "Continuer", en: "Continue", es: "Continuar" },
  "beta.signup.back": { fr: "Retour", en: "Back", es: "Atrás" },
  "beta.signup.name": { fr: "Prénom", en: "First name", es: "Nombre" },
  "beta.signup.surveyFailed": {
    fr: "Votre compte est créé, mais le questionnaire n'a pas pu être enregistré.",
    en: "Your account is created, but the questionnaire could not be saved.",
    es: "Tu cuenta está creada, pero no se pudo guardar el cuestionario.",
  },

  // ---- questionnaire ----
  "beta.q.section.journey": {
    fr: "Votre parcours",
    en: "Your journey",
    es: "Tu recorrido",
  },
  "beta.q.section.situation": {
    fr: "Votre situation",
    en: "Your situation",
    es: "Tu situación",
  },
  "beta.q.section.passions": {
    fr: "Passions et centres d'intérêt",
    en: "Passions and interests",
    es: "Pasiones e intereses",
  },
  "beta.q.section.expectations": {
    fr: "Vos attentes",
    en: "Your expectations",
    es: "Tus expectativas",
  },
  "beta.q.origin": {
    fr: "D'où venez-vous (pays / ville) ?",
    en: "Where are you from (country / city)?",
    es: "¿De dónde vienes (país / ciudad)?",
  },
  "beta.q.nationality": {
    fr: "Nationalité(s)",
    en: "Nationality(ies)",
    es: "Nacionalidad(es)",
  },
  "beta.q.moves": {
    fr: "Est-ce votre premier déménagement dans un autre pays ou une autre ville ?",
    en: "Is this your first move to another country or city?",
    es: "¿Es tu primera mudanza a otro país o ciudad?",
  },
  "beta.q.moves.first": {
    fr: "Oui, c'est la première fois",
    en: "Yes, first time",
    es: "Sí, es la primera vez",
  },
  "beta.q.moves.some": {
    fr: "J'ai déjà déménagé 1 à 2 fois",
    en: "I've moved 1–2 times before",
    es: "Ya me mudé 1 o 2 veces",
  },
  "beta.q.moves.many": {
    fr: "Je déménage souvent",
    en: "I move often",
    es: "Me mudo a menudo",
  },
  "beta.q.reason": {
    fr: "Pourquoi Montpellier ?",
    en: "Why Montpellier?",
    es: "¿Por qué Montpellier?",
  },
  "beta.q.reason.work": { fr: "Travail", en: "Work", es: "Trabajo" },
  "beta.q.reason.studies": { fr: "Études", en: "Studies", es: "Estudios" },
  "beta.q.reason.family": {
    fr: "Famille / couple",
    en: "Family / partner",
    es: "Familia / pareja",
  },
  "beta.q.reason.lifestyle": {
    fr: "Qualité de vie",
    en: "Quality of life",
    es: "Calidad de vida",
  },
  "beta.q.reason.retirement": {
    fr: "Retraite",
    en: "Retirement",
    es: "Jubilación",
  },
  "beta.q.reason.other": { fr: "Autre", en: "Other", es: "Otro" },
  "beta.q.arrival": {
    fr: "Où en êtes-vous ?",
    en: "Where are you at?",
    es: "¿En qué punto estás?",
  },
  "beta.q.since": {
    fr: "Depuis quand êtes-vous (ou serez-vous) à Montpellier ?",
    en: "Since when are you (or will you be) in Montpellier?",
    es: "¿Desde cuándo estás (o estarás) en Montpellier?",
  },
  "beta.q.household": {
    fr: "Vous arrivez…",
    en: "You are moving…",
    es: "Llegas…",
  },
  "beta.q.household.alone": { fr: "Seul·e", en: "Alone", es: "Solo/a" },
  "beta.q.household.couple": {
    fr: "En couple",
    en: "As a couple",
    es: "En pareja",
  },
  "beta.q.household.family": {
    fr: "En famille avec enfant(s)",
    en: "With children",
    es: "En familia con hijos",
  },
  "beta.q.household.friends": {
    fr: "Avec des amis / colocation",
    en: "With friends / flatmates",
    es: "Con amigos / piso compartido",
  },
  "beta.q.occupation": {
    fr: "Situation professionnelle",
    en: "Occupation",
    es: "Situación profesional",
  },
  "beta.q.occupation.employee": {
    fr: "Salarié·e",
    en: "Employee",
    es: "Asalariado/a",
  },
  "beta.q.occupation.freelance": {
    fr: "Indépendant·e / entrepreneur",
    en: "Freelance / founder",
    es: "Autónomo/a / emprendedor/a",
  },
  "beta.q.occupation.student": {
    fr: "Étudiant·e",
    en: "Student",
    es: "Estudiante",
  },
  "beta.q.occupation.seeking": {
    fr: "En recherche d'emploi",
    en: "Job seeking",
    es: "Buscando empleo",
  },
  "beta.q.occupation.retired": {
    fr: "Retraité·e",
    en: "Retired",
    es: "Jubilado/a",
  },
  "beta.q.occupation.other": { fr: "Autre", en: "Other", es: "Otro" },
  "beta.q.age": { fr: "Tranche d'âge", en: "Age range", es: "Rango de edad" },
  "beta.q.frenchLevel": {
    fr: "Votre niveau de français",
    en: "Your level of French",
    es: "Tu nivel de francés",
  },
  "beta.q.frenchLevel.none": {
    fr: "Débutant",
    en: "Beginner",
    es: "Principiante",
  },
  "beta.q.frenchLevel.basic": {
    fr: "Intermédiaire",
    en: "Intermediate",
    es: "Intermedio",
  },
  "beta.q.frenchLevel.fluent": {
    fr: "Courant / natif",
    en: "Fluent / native",
    es: "Fluido / nativo",
  },
  "beta.q.passions": {
    fr: "Qu'aimez-vous faire ? (plusieurs choix)",
    en: "What do you enjoy? (several choices)",
    es: "¿Qué te gusta hacer? (varias opciones)",
  },
  "beta.q.passions.other": {
    fr: "Autres passions (séparées par des virgules)",
    en: "Other passions (comma-separated)",
    es: "Otras pasiones (separadas por comas)",
  },
  "beta.q.needs": {
    fr: "Qu'attendez-vous d'une application pour les nouveaux arrivants ? (plusieurs choix)",
    en: "What do you expect from an app for newcomers? (several choices)",
    es: "¿Qué esperas de una app para recién llegados? (varias opciones)",
  },
  "beta.q.needs.friends": {
    fr: "Me faire des amis",
    en: "Make friends",
    es: "Hacer amigos",
  },
  "beta.q.needs.network": {
    fr: "Développer mon réseau pro",
    en: "Grow my professional network",
    es: "Ampliar mi red profesional",
  },
  "beta.q.needs.events": {
    fr: "Trouver des sorties et événements",
    en: "Find outings and events",
    es: "Encontrar planes y eventos",
  },
  "beta.q.needs.admin": {
    fr: "Être aidé·e dans mes démarches",
    en: "Get help with paperwork",
    es: "Ayuda con los trámites",
  },
  "beta.q.needs.deals": {
    fr: "Bons plans et réductions",
    en: "Deals and discounts",
    es: "Buenos planes y descuentos",
  },
  "beta.q.needs.housing": { fr: "Logement", en: "Housing", es: "Vivienda" },
  "beta.q.needs.language": {
    fr: "Apprendre / pratiquer le français",
    en: "Learn / practise French",
    es: "Aprender / practicar francés",
  },
  "beta.q.expectations": {
    fr: "En quelques mots, qu'est-ce qui rendrait votre arrivée plus facile ?",
    en: "In a few words, what would make your arrival easier?",
    es: "En pocas palabras, ¿qué haría más fácil tu llegada?",
  },
  "beta.q.heardFrom": {
    fr: "Comment avez-vous connu New Here ?",
    en: "How did you hear about New Here?",
    es: "¿Cómo conociste New Here?",
  },
  "beta.q.optional": { fr: "facultatif", en: "optional", es: "opcional" },

  // ---- arrival situation (profile + questionnaire) ----
  "beta.situation.considering": {
    fr: "Je pense vivre à Montpellier",
    en: "I'm thinking of living in Montpellier",
    es: "Estoy pensando en vivir en Montpellier",
  },
  "beta.situation.planning": {
    fr: "J'organise mon installation à Montpellier",
    en: "I'm planning my move to Montpellier",
    es: "Estoy organizando mi mudanza a Montpellier",
  },
  "beta.situation.arrived": {
    fr: "Je suis récemment arrivé·e à Montpellier",
    en: "I recently arrived in Montpellier",
    es: "Llegué hace poco a Montpellier",
  },
  "beta.profile.situation": {
    fr: "Ma situation",
    en: "My situation",
    es: "Mi situación",
  },
  "beta.profile.language": {
    fr: "Langue de l'application",
    en: "App language",
    es: "Idioma de la app",
  },
  "beta.profile.languageHint": {
    fr: "Utilisée pour l'interface, les événements et vos notifications.",
    en: "Used for the interface, events and your notifications.",
    es: "Se usa para la interfaz, los eventos y tus notificaciones.",
  },
  "beta.profile.shared": {
    fr: "Coordonnées partagées avec mes connexions",
    en: "Contact details shared with my connections",
    es: "Datos de contacto compartidos con mis conexiones",
  },
  "beta.profile.sharedHint": {
    fr: "Seuls les canaux cochés (et renseignés) seront visibles par les personnes avec qui vous matchez.",
    en: "Only the ticked (and filled-in) channels are visible to people you match with.",
    es: "Solo los canales marcados (y rellenados) serán visibles para las personas con las que conectes.",
  },
  "beta.contact.email": { fr: "Email", en: "Email", es: "Email" },
  "beta.contact.phone": { fr: "Téléphone", en: "Phone", es: "Teléfono" },
  "beta.contact.whatsapp": { fr: "WhatsApp", en: "WhatsApp", es: "WhatsApp" },
  "beta.contact.telegram": { fr: "Telegram", en: "Telegram", es: "Telegram" },
  "beta.contact.instagram": {
    fr: "Instagram",
    en: "Instagram",
    es: "Instagram",
  },

  // ---- plans ----
  "beta.plans.title": { fr: "Formules", en: "Plans", es: "Planes" },
  "beta.plans.current": { fr: "Votre formule", en: "Your plan", es: "Tu plan" },
  "beta.plans.soon": {
    fr: "Bientôt disponible",
    en: "Coming soon",
    es: "Próximamente",
  },
  "beta.plans.free": { fr: "Gratuite", en: "Free", es: "Gratuito" },
  "beta.plans.free.f1": {
    fr: "Tous les événements et l'agenda",
    en: "All events and the calendar",
    es: "Todos los eventos y la agenda",
  },
  "beta.plans.free.f2": {
    fr: "Rencontres après les événements",
    en: "Meet people after events",
    es: "Conexiones después de los eventos",
  },
  "beta.plans.free.f3": {
    fr: "Cadeaux de bienvenue partenaires",
    en: "Partner welcome gifts",
    es: "Regalos de bienvenida de socios",
  },
  "beta.plans.premium": { fr: "Premium", en: "Premium", es: "Premium" },
  "beta.plans.premium.f1": {
    fr: "Tarifs membres sur les événements",
    en: "Member prices on events",
    es: "Precios de miembro en eventos",
  },
  "beta.plans.premium.f2": {
    fr: "Réductions chez les partenaires",
    en: "Partner discounts",
    es: "Descuentos en socios",
  },
  "beta.plans.premium.f3": {
    fr: "Opportunités exclusives",
    en: "Exclusive opportunities",
    es: "Oportunidades exclusivas",
  },
  "beta.plans.coaching": { fr: "Coaching", en: "Coaching", es: "Coaching" },
  "beta.plans.coaching.f1": {
    fr: "Tout Premium",
    en: "Everything in Premium",
    es: "Todo Premium",
  },
  "beta.plans.coaching.f2": {
    fr: "Accompagnement personnalisé à l'installation",
    en: "One-to-one help settling in",
    es: "Acompañamiento personalizado para instalarte",
  },
  "beta.plans.coaching.f3": {
    fr: "Un city connector dédié",
    en: "A dedicated city connector",
    es: "Un city connector dedicado",
  },

  // ---- Premium teasers ----
  "beta.premium.price": {
    fr: "{price} en Premium",
    en: "{price} with Premium",
    es: "{price} con Premium",
  },
  "beta.premium.save": {
    fr: "Économisez {amount} avec Premium (bientôt disponible)",
    en: "Save {amount} with Premium (coming soon)",
    es: "Ahorra {amount} con Premium (próximamente)",
  },
  "beta.premium.badge": { fr: "Premium", en: "Premium", es: "Premium" },
  "beta.premium.offerLocked": {
    fr: "Réduction réservée aux membres Premium (bientôt disponible)",
    en: "Discount reserved for Premium members (coming soon)",
    es: "Descuento reservado a miembros Premium (próximamente)",
  },

  // ---- Discover ----
  "beta.discover.offers": {
    fr: "Services & produits pour vous",
    en: "Services & products for you",
    es: "Servicios y productos para ti",
  },
  "beta.discover.events": {
    fr: "Événements pour vous",
    en: "Events for you",
    es: "Eventos para ti",
  },
  "beta.discover.allOffers": {
    fr: "Tous les services & produits",
    en: "All services & products",
    es: "Todos los servicios y productos",
  },
} satisfies Messages;
