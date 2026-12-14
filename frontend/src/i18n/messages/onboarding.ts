import type { Messages } from "../types";

/** A1 onboarding + arrival referential (ADR-091). */
export const onboarding = {
  // ---- A1-3 welcome ----
  "onboarding.welcome.title": {
    fr: "Bienvenue {name}",
    en: "Welcome {name}",
    es: "Bienvenido/a {name}",
  },
  "onboarding.welcome.titleNoName": {
    fr: "Bienvenue",
    en: "Welcome",
    es: "Bienvenido/a",
  },
  "onboarding.welcome.sub": {
    fr: "5 questions pour personnaliser votre installation.",
    en: "5 questions to tailor your move.",
    es: "5 preguntas para personalizar tu instalación.",
  },
  "onboarding.welcome.duration": {
    fr: "Durée : 1 minute",
    en: "Takes 1 minute",
    es: "Duración: 1 minuto",
  },
  "onboarding.welcome.nameLabel": {
    fr: "Votre prénom",
    en: "Your first name",
    es: "Tu nombre",
  },
  "onboarding.welcome.start": { fr: "Commencer", en: "Start", es: "Empezar" },

  // ---- questions ----
  "onboarding.progress": {
    fr: "Question {current} sur {total}",
    en: "Question {current} of {total}",
    es: "Pregunta {current} de {total}",
  },
  "onboarding.next": { fr: "Suivant", en: "Next", es: "Siguiente" },
  "onboarding.back": { fr: "Retour", en: "Back", es: "Atrás" },
  "onboarding.skip": { fr: "Passer", en: "Skip", es: "Omitir" },
  "onboarding.saveFailed": {
    fr: "Votre réponse n'a pas pu être enregistrée. Réessayez.",
    en: "Your answer could not be saved. Please try again.",
    es: "No se pudo guardar tu respuesta. Inténtalo de nuevo.",
  },
  "onboarding.q.arrival_month": {
    fr: "Quand arrivez-vous, ou quand êtes-vous arrivé, à Montpellier ?",
    en: "When are you arriving, or when did you arrive, in Montpellier?",
    es: "¿Cuándo llegas, o cuándo llegaste, a Montpellier?",
  },
  "onboarding.q.situation": {
    fr: "Quelle est votre situation ?",
    en: "What is your situation?",
    es: "¿Cuál es tu situación?",
  },
  "onboarding.q.districts": {
    fr: "Dans quel(s) quartier(s) ou commune(s) vivez-vous, ou pensez-vous vivre ?",
    en: "Which district(s) or town(s) do you live in, or plan to live in?",
    es: "¿En qué barrio(s) o municipio(s) vives o piensas vivir?",
  },
  "onboarding.q.languages": {
    fr: "Quelles langues parlez-vous ?",
    en: "Which languages do you speak?",
    es: "¿Qué idiomas hablas?",
  },
  "onboarding.q.priority_needs": {
    fr: "Vos 3 besoins prioritaires",
    en: "Your top 3 needs",
    es: "Tus 3 necesidades prioritarias",
  },
  "onboarding.hint.multiple": {
    fr: "Plusieurs réponses possibles.",
    en: "Select all that apply.",
    es: "Puedes elegir varias respuestas.",
  },
  "onboarding.hint.needs": {
    fr: "Jusqu'à 3 choix, sans ordre.",
    en: "Up to 3, in no particular order.",
    es: "Hasta 3, sin orden.",
  },
  "onboarding.arrival.label": {
    fr: "Mois d'arrivée",
    en: "Arrival month",
    es: "Mes de llegada",
  },
  "onboarding.districts.search": {
    fr: "Rechercher un quartier ou une commune",
    en: "Search a district or town",
    es: "Buscar un barrio o municipio",
  },
  "onboarding.districts.selectSector": {
    fr: "Tout le secteur",
    en: "Whole area",
    es: "Todo el sector",
  },
  "onboarding.districts.unknown": {
    fr: "Je ne sais pas encore",
    en: "I don't know yet",
    es: "Todavía no lo sé",
  },
  "onboarding.languages.other": {
    fr: "Autre langue",
    en: "Other language",
    es: "Otro idioma",
  },
  "onboarding.languages.otherPlaceholder": {
    fr: "Ex. : portugais, arabe",
    en: "E.g. Portuguese, Arabic",
    es: "Ej.: portugués, árabe",
  },

  // ---- vocab ----
  "onboarding.situation.student": {
    fr: "Étudiant·e",
    en: "Student",
    es: "Estudiante",
  },
  "onboarding.situation.employee": {
    fr: "Salarié·e",
    en: "Employee",
    es: "Asalariado/a",
  },
  "onboarding.situation.self_employed": {
    fr: "Indépendant·e",
    en: "Self-employed",
    es: "Autónomo/a",
  },
  "onboarding.situation.job_seeker": {
    fr: "En recherche d'emploi",
    en: "Looking for a job",
    es: "Buscando empleo",
  },
  "onboarding.situation.family": { fr: "Famille", en: "Family", es: "Familia" },
  "onboarding.need.housing": { fr: "Logement", en: "Housing", es: "Vivienda" },
  "onboarding.need.paperwork": {
    fr: "Démarches",
    en: "Paperwork",
    es: "Trámites",
  },
  "onboarding.need.health": { fr: "Santé", en: "Health", es: "Salud" },
  "onboarding.need.mobility": {
    fr: "Mobilité",
    en: "Getting around",
    es: "Movilidad",
  },
  "onboarding.need.employment": { fr: "Emploi", en: "Work", es: "Empleo" },
  "onboarding.need.social": {
    fr: "Lien social",
    en: "Meeting people",
    es: "Vida social",
  },
  "onboarding.need.other": { fr: "Autre", en: "Other", es: "Otro" },
  "onboarding.situation.retired": {
    fr: "Retraité·e",
    en: "Retired",
    es: "Jubilado/a",
  },
  "onboarding.situation.other": { fr: "Autre", en: "Other", es: "Otra" },
  "onboarding.other.label": {
    fr: "Précisez ce que vous entendez par « Autre »",
    en: "Tell us what you mean by “Other”",
    es: "Precise qué quiere decir con «Otro»",
  },
  "onboarding.other.placeholder": {
    fr: "En quelques mots…",
    en: "In a few words…",
    es: "En pocas palabras…",
  },
  "onboarding.arrival.month": { fr: "Mois", en: "Month", es: "Mes" },
  "onboarding.arrival.year": { fr: "Année", en: "Year", es: "Año" },
  "onboarding.status.not_arrived": {
    fr: "Pas encore arrivé·e",
    en: "Not arrived yet",
    es: "Aún no ha llegado",
  },
  "onboarding.status.recent": {
    fr: "Arrivé·e depuis moins de 3 mois",
    en: "Arrived less than 3 months ago",
    es: "Llegó hace menos de 3 meses",
  },
  "onboarding.status.settled": {
    fr: "Arrivé·e depuis plus de 3 mois",
    en: "Arrived more than 3 months ago",
    es: "Llegó hace más de 3 meses",
  },

  // ---- A1-9 plan d'installation ----
  "onboarding.plan.title": {
    fr: "Votre plan d'installation",
    en: "Your settling-in plan",
    es: "Tu plan de instalación",
  },
  "onboarding.plan.sub": {
    fr: "Une première sélection, choisie d'après vos réponses.",
    en: "A first selection, based on your answers.",
    es: "Una primera selección, según tus respuestas.",
  },
  "onboarding.plan.empty": {
    fr: "Rien ne correspond encore à votre profil. Retrouvez notre guide d'installation et les prochains événements New Here.",
    en: "Nothing matches your profile yet. See our settling-in guide and the next New Here events.",
    es: "Aún no hay nada para tu perfil. Consulta nuestra guía de instalación y los próximos eventos New Here.",
  },
  "onboarding.plan.see": { fr: "Voir", en: "See", es: "Ver" },
  "onboarding.plan.continue": {
    fr: "Accéder à l'app",
    en: "Go to the app",
    es: "Ir a la app",
  },

  // ---- banner + profile ----
  "onboarding.banner": {
    fr: "Il vous reste {n} questions pour des recommandations sur mesure.",
    en: "{n} questions left for tailored recommendations.",
    es: "Te quedan {n} preguntas para recomendaciones a medida.",
  },
  "onboarding.banner.cta": { fr: "Continuer", en: "Continue", es: "Continuar" },
  "onboarding.profile.title": {
    fr: "Mon installation",
    en: "My move",
    es: "Mi instalación",
  },
  "onboarding.profile.edit": { fr: "Modifier", en: "Edit", es: "Editar" },
  "onboarding.profile.notAnswered": {
    fr: "Non renseigné",
    en: "Not answered",
    es: "Sin responder",
  },
  "onboarding.profile.skipped": { fr: "Passée", en: "Skipped", es: "Omitida" },
  "onboarding.save": { fr: "Enregistrer", en: "Save", es: "Guardar" },
} satisfies Messages;
