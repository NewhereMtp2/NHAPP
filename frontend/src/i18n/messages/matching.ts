import type { Messages } from "../types";

/** Post-event connections: the match panel, the connections list, blocking and reporting. */
export const matching = {
  "connections.eyebrow": { fr: "Ta communauté", en: "Your community", es: "Tu comunidad" },
  "connections.title": { fr: "Mes", en: "My", es: "Mis" },
  "connections.accent": { fr: "rencontres", en: "connections", es: "encuentros" },
  "connections.subtitle": {
    fr: "Les personnes rencontrées qui ont matché avec toi — et leurs coordonnées.",
    en: "The people you met who matched with you — and how to reach them.",
    es: "Las personas que conociste y con las que has hecho match, y cómo contactarlas.",
  },
  "connections.empty.title": {
    fr: "Aucune rencontre pour le moment",
    en: "No connections yet",
    es: "Aún no hay encuentros",
  },
  "connections.empty.detail": {
    fr: "Active « Apparaître dans la liste de rencontres » sur un événement où tu étais présent·e — quand quelqu'un te répond, vous apparaissez ici avec ses coordonnées.",
    en: "Turn on “Appear in the connections list” for an event you attended — when someone answers, they show up here with their contact details.",
    es: "Activa «Aparecer en la lista de encuentros» en un evento al que hayas asistido: cuando alguien te responda, aparecerá aquí con sus datos de contacto.",
  },

  // --- Match panel (per occurrence) ---
  "match.panel.title": {
    fr: "Les personnes présentes",
    en: "People who were there",
    es: "Personas que asistieron",
  },
  "match.panel.hint": {
    fr: "Choisis le type de lien que tu proposes. L'autre personne ne le voit que si c'est réciproque.",
    en: "Pick the kind of connection you're offering. The other person only sees it if it's mutual.",
    es: "Elige el tipo de vínculo que propones. La otra persona solo lo ve si es recíproco.",
  },
  "match.panel.empty": {
    fr: "Personne d'autre n'a encore activé les rencontres sur cet événement.",
    en: "Nobody else has turned connections on for this event yet.",
    es: "Nadie más ha activado los encuentros para este evento todavía.",
  },
  "match.matched": { fr: "Vous avez matché", en: "You matched", es: "Habéis hecho match" },
  "match.alreadyMet": {
    fr: "Déjà rencontré ailleurs",
    en: "Already connected elsewhere",
    es: "Ya conectados en otro sitio",
  },
  "match.toast.sent": {
    fr: "Proposition envoyée.",
    en: "Interest sent.",
    es: "Propuesta enviada.",
  },
  "match.toast.matched": {
    fr: "C'est un match ! Vous avez maintenant accès à vos coordonnées.",
    en: "It's a match! You can now see each other's contact details.",
    es: "¡Es un match! Ahora podéis ver vuestros datos de contacto.",
  },

  "match.seeConnections": {
    fr: "Voir mes rencontres",
    en: "See my connections",
    es: "Ver mis encuentros",
  },

  // --- Rating ---
  "rating.title": { fr: "Ton avis", en: "Your rating", es: "Tu valoración" },
  "rating.hint": {
    fr: "Comment était cet événement ?",
    en: "How was this event?",
    es: "¿Qué tal estuvo el evento?",
  },
  "rating.saved": { fr: "Merci pour ton avis.", en: "Thanks for your rating.", es: "Gracias por tu valoración." },
  "rating.commentPlaceholder": {
    fr: "Un mot sur l'événement (facultatif)…",
    en: "A word about the event (optional)…",
    es: "Unas palabras sobre el evento (opcional)…",
  },

  // --- Contact channels ---
  "contact.copy": { fr: "Copier {channel}", en: "Copy {channel}", es: "Copiar {channel}" },
  "contact.copied": { fr: "{channel} copié.", en: "{channel} copied.", es: "{channel} copiado." },
  "contact.open": { fr: "Ouvrir {channel}", en: "Open {channel}", es: "Abrir {channel}" },
  "contact.call": { fr: "Appeler", en: "Call", es: "Llamar" },
  "contact.write": { fr: "Écrire un email", en: "Send an email", es: "Enviar un correo" },
  "contact.copyFailed": {
    fr: "Copie impossible — {channel} : {value}",
    en: "Couldn't copy — {channel}: {value}",
    es: "No se ha podido copiar: {channel}: {value}",
  },
  "contact.none": {
    fr: "Cette personne n'a pas partagé de coordonnées.",
    en: "This person hasn't shared any contact details.",
    es: "Esta persona no ha compartido datos de contacto.",
  },

  // --- Anonymous magic-link landing (ADR-049) ---
  "matchLanding.title": {
    fr: "Rencontres NewHere",
    en: "NewHere connections",
    es: "Encuentros de NewHere",
  },
  "matchLanding.greeting": {
    fr: "Bonjour {name} — voici les autres participant·es ouvert·es aux rencontres.",
    en: "Hello {name} — here are the other attendees open to connecting.",
    es: "Hola {name}: estas son las demás personas abiertas a conocerse.",
  },
  "matchLanding.missingToken": {
    fr: "Lien invalide : il manque le jeton d'accès. Ouvre le lien depuis l'email reçu.",
    en: "Invalid link: the access token is missing. Open the link from the email you received.",
    es: "Enlace no válido: falta el token de acceso. Ábrelo desde el correo que has recibido.",
  },
  "matchLanding.empty.title": {
    fr: "Personne pour le moment",
    en: "Nobody yet",
    es: "Nadie por ahora",
  },
  "matchLanding.empty.detail": {
    fr: "Aucun autre participant n'est ouvert aux rencontres pour cet événement. Reviens un peu plus tard.",
    en: "No other attendee is open to connecting for this event. Come back a little later.",
    es: "Ningún otro asistente está abierto a conocer gente en este evento. Vuelve un poco más tarde.",
  },
  "matchLanding.reciprocal": {
    fr: "C'est réciproque avec {name} ! 🎉 Vous allez recevoir vos coordonnées par email.",
    en: "It's mutual with {name}! 🎉 You'll both get each other's details by email.",
    es: "¡Es recíproco con {name}! 🎉 Recibiréis vuestros datos por correo.",
  },
  "matchLanding.sent": {
    fr: "Intérêt envoyé à {name}.",
    en: "Interest sent to {name}.",
    es: "Interés enviado a {name}.",
  },

  "user.contactPrivate": {
    fr: "Les coordonnées ne sont partagées qu'en cas de rencontre réciproque.",
    en: "Contact details are only shared when the interest is mutual.",
    es: "Los datos de contacto solo se comparten si el interés es mutuo.",
  },

  // --- Block & report ---
  "moderation.block": { fr: "Bloquer", en: "Block", es: "Bloquear" },
  "moderation.report": { fr: "Signaler", en: "Report", es: "Denunciar" },
  "moderation.block.title": {
    fr: "Bloquer {name} ?",
    en: "Block {name}?",
    es: "¿Bloquear a {name}?",
  },
  "moderation.block.detail": {
    fr: "Vous disparaissez l'un·e de l'autre : cette personne ne sera plus proposée dans tes rencontres, ni toi dans les siennes.",
    en: "You disappear from each other: this person will no longer be suggested in your connections, nor you in theirs.",
    es: "Desaparecéis el uno del otro: esta persona ya no aparecerá en tus encuentros, ni tú en los suyos.",
  },
  "moderation.block.toast": {
    fr: "{name} a été bloqué·e.",
    en: "{name} has been blocked.",
    es: "Has bloqueado a {name}.",
  },
  "moderation.report.title": {
    fr: "Signaler {name}",
    en: "Report {name}",
    es: "Denunciar a {name}",
  },
  "moderation.report.detail": {
    fr: "Un membre de l'équipe NewHere examinera ce signalement. Dis-nous ce qui s'est passé.",
    en: "Someone from the NewHere team will look into this. Tell us what happened.",
    es: "Alguien del equipo de NewHere lo revisará. Cuéntanos qué ha pasado.",
  },
  "moderation.report.reason": { fr: "Motif", en: "Reason", es: "Motivo" },
  "moderation.report.details": {
    fr: "Détails (facultatif)",
    en: "Details (optional)",
    es: "Detalles (opcional)",
  },
  "moderation.report.toast": {
    fr: "Signalement transmis. Merci — l'équipe s'en occupe.",
    en: "Report sent. Thank you — the team will take it from here.",
    es: "Denuncia enviada. Gracias, el equipo se encarga.",
  },
  "moderation.report.alsoBlock": {
    fr: "Bloquer aussi cette personne",
    en: "Also block this person",
    es: "Bloquear también a esta persona",
  },
} satisfies Messages;
