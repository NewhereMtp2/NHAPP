import type { Messages } from "../types";

/** Porte B — partner link, guest purchase, activation (ADR-093). */
export const porteB = {
  "porteB.bookedVia": {
    fr: "Réservation via New Here",
    en: "Booking via New Here",
    es: "Reserva a través de New Here",
  },
  "porteB.participants": {
    fr: "{n} participant(s)",
    en: "{n} participant(s)",
    es: "{n} participante(s)",
  },
  "porteB.seatsLeft": {
    fr: "{n} place(s) restante(s)",
    en: "{n} seat(s) left",
    es: "{n} plaza(s) disponible(s)",
  },
  "porteB.book": { fr: "Réserver", en: "Book", es: "Reservar" },
  "porteB.firstName": { fr: "Prénom", en: "First name", es: "Nombre" },
  "porteB.terms": {
    fr: "J'accepte les CGV",
    en: "I accept the terms of sale",
    es: "Acepto las condiciones de venta",
  },
  "porteB.cgv": { fr: "CGV", en: "Terms of sale", es: "Condiciones de venta" },
  "porteB.haveAccount": {
    fr: "J'ai déjà un compte",
    en: "I already have an account",
    es: "Ya tengo una cuenta",
  },
  "porteB.paymentRefused": {
    fr: "Le paiement n'a pas abouti. Vos informations sont conservées, vous pouvez réessayer.",
    en: "The payment didn't go through. Your details are kept, you can try again.",
    es: "El pago no se ha completado. Tus datos se conservan, puedes volver a intentarlo.",
  },
  // ---- Sold out → waitlist ----
  "porteB.waitlist.title": {
    fr: "Complet — prévenez-moi si une place se libère",
    en: "Sold out — tell me if a seat frees up",
    es: "Completo: avísame si se libera una plaza",
  },
  "porteB.waitlist.submit": {
    fr: "M'inscrire sur la liste d'attente",
    en: "Join the waiting list",
    es: "Apuntarme a la lista de espera",
  },
  "porteB.waitlist.done": {
    fr: "C'est noté : nous vous écrirons si une place se libère.",
    en: "Noted: we'll write to you if a seat frees up.",
    es: "Anotado: te escribiremos si se libera una plaza.",
  },
  // ---- B-3 confirmation ----
  "porteB.confirm.title": {
    fr: "C'est réservé !",
    en: "You're booked!",
    es: "¡Reservado!",
  },
  "porteB.confirm.pending": {
    fr: "Paiement en cours de confirmation…",
    en: "Confirming your payment…",
    es: "Confirmando tu pago…",
  },
  "porteB.confirm.sent": {
    fr: "Votre billet vient de partir à {email}.",
    en: "Your ticket has been sent to {email}.",
    es: "Tu entrada se ha enviado a {email}.",
  },
  "porteB.confirm.onAccount": {
    fr: "Votre billet est dans votre espace New Here.",
    en: "Your ticket is in your New Here space.",
    es: "Tu entrada está en tu espacio New Here.",
  },
  "porteB.confirm.seeTicket": {
    fr: "Voir mon billet",
    en: "See my ticket",
    es: "Ver mi entrada",
  },
  "porteB.activate.title": {
    fr: "Activez votre espace en 1 clic",
    en: "Activate your space in 1 click",
    es: "Activa tu espacio en 1 clic",
  },
  "porteB.activate.benefit1": {
    fr: "Votre billet toujours accessible",
    en: "Your ticket, always at hand",
    es: "Tu entrada, siempre a mano",
  },
  "porteB.activate.benefit2": {
    fr: "Rencontrez les autres participants",
    en: "Meet the other participants",
    es: "Conoce a los demás participantes",
  },
  "porteB.activate.benefit3": {
    fr: "Les offres du partenaire",
    en: "The partner's offers",
    es: "Las ofertas del socio",
  },
  "porteB.activate.cta": {
    fr: "Activer mon espace",
    en: "Activate my space",
    es: "Activar mi espacio",
  },
  "porteB.activate.later": {
    fr: "Plus tard — mon billet reste valable sans compte",
    en: "Later — my ticket stays valid without an account",
    es: "Más tarde: mi entrada sigue siendo válida sin cuenta",
  },
  "porteB.activate.laterDone": {
    fr: "Pas de souci : le lien d'activation est aussi dans l'email de votre billet.",
    en: "No problem: the activation link is also in your ticket email.",
    es: "Sin problema: el enlace de activación también está en el correo de tu entrada.",
  },
  // ---- B-4 activation screen ----
  "porteB.activatePage.sub": {
    fr: "Confirmez votre email : vous recevez un lien et un code.",
    en: "Confirm your email: you'll get a link and a code.",
    es: "Confirma tu email: recibirás un enlace y un código.",
  },
} satisfies Messages;
