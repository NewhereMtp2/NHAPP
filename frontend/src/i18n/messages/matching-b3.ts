import type { Messages } from "../types";

/** B3 matching form — B-5 (ADR-095). */
export const matchingB3 = {
  "matchingB3.title": {
    fr: "Activer le matching",
    en: "Turn matching on",
    es: "Activar el matching",
  },
  "matchingB3.lead": {
    fr: "{n} personnes participent. Activez le matching pour savoir qui rencontrer.",
    en: "{n} people are going. Turn matching on to find out who to meet.",
    es: "{n} personas participan. Activa el matching para saber a quién conocer.",
  },
  "matchingB3.leadNoCount": {
    fr: "Activez le matching pour savoir qui rencontrer.",
    en: "Turn matching on to find out who to meet.",
    es: "Activa el matching para saber a quién conocer.",
  },
  "matchingB3.interests": {
    fr: "Centres d'intérêt",
    en: "Interests",
    es: "Intereses",
  },
  "matchingB3.interestsPlaceholder": {
    fr: "Ex. : randonnée, jazz, cuisine",
    en: "E.g. hiking, jazz, cooking",
    es: "Ej.: senderismo, jazz, cocina",
  },
  "matchingB3.languages": {
    fr: "Langues parlées",
    en: "Languages spoken",
    es: "Idiomas hablados",
  },
  "matchingB3.context": {
    fr: "Vous cherchez des rencontres…",
    en: "You're looking for…",
    es: "Buscas conocer gente…",
  },
  "matchingB3.context.friend": { fr: "Amicales", en: "Friends", es: "Amistad" },
  "matchingB3.context.pro": {
    fr: "Professionnelles",
    en: "Professional contacts",
    es: "Profesional",
  },
  "matchingB3.context.both": { fr: "Les deux", en: "Both", es: "Ambas" },
  "matchingB3.consent": {
    fr: "J'accepte d'apparaître dans la liste de mise en relation de mes événements. Mes coordonnées ne sont partagées qu'en cas d'intérêt réciproque.",
    en: "I agree to appear in the match list of my events. My contact details are shared only when the interest is mutual.",
    es: "Acepto aparecer en la lista de contactos de mis eventos. Mis datos solo se comparten si el interés es mutuo.",
  },
  "matchingB3.submit": {
    fr: "Activer le matching",
    en: "Turn matching on",
    es: "Activar el matching",
  },
  "unsubscribe.title": {
    fr: "Invitations au matching",
    en: "Matching invitations",
    es: "Invitaciones al matching",
  },
  "unsubscribe.lead": {
    fr: "Ne plus recevoir d'invitation à activer le matching sur {email} ?",
    en: "Stop receiving invitations to turn matching on at {email}?",
    es: "¿Dejar de recibir invitaciones para activar el matching en {email}?",
  },
  "unsubscribe.confirm": {
    fr: "Me désinscrire",
    en: "Unsubscribe",
    es: "Darme de baja",
  },
  "unsubscribe.done": {
    fr: "C'est noté : vous ne recevrez plus ces invitations.",
    en: "Done: you won't receive these invitations any more.",
    es: "Hecho: ya no recibirás estas invitaciones.",
  },
} satisfies Messages;
