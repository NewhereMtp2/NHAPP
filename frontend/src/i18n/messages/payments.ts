import type { Messages } from "../types";

/** Partner Stripe Connect onboarding (ADR-105). */
export const payments = {
  "nav.partner.payments": { fr: "Paiements", en: "Payments", es: "Pagos" },
  "payments.title": {
    fr: "💳 Encaisser vos ventes",
    en: "💳 Get paid for your sales",
    es: "💳 Cobrar tus ventas",
  },
  "payments.subtitle": {
    fr: "Les paiements de vos événements et services arrivent directement sur votre compte Stripe.",
    en: "Payments for your events and services go straight to your Stripe account.",
    es: "Los pagos de tus eventos y servicios llegan directamente a tu cuenta Stripe.",
  },
  "payments.status.none": {
    fr: "Pas encore de compte de paiement",
    en: "No payment account yet",
    es: "Aún no hay cuenta de pago",
  },
  "payments.status.pending": {
    fr: "Inscription en cours",
    en: "Sign-up in progress",
    es: "Registro en curso",
  },
  "payments.status.active": {
    fr: "Compte actif : vous pouvez encaisser",
    en: "Account active: you can take payments",
    es: "Cuenta activa: puedes cobrar",
  },
  "payments.status.restricted": {
    fr: "Compte bloqué ou incomplet",
    en: "Account restricted or incomplete",
    es: "Cuenta bloqueada o incompleta",
  },
  "payments.hint.none": {
    fr: "Stripe vous demandera votre identité, votre activité et votre compte bancaire. Comptez une dizaine de minutes.",
    en: "Stripe will ask for your identity, your business and your bank account. It takes about ten minutes.",
    es: "Stripe te pedirá tu identidad, tu actividad y tu cuenta bancaria. Unos diez minutos.",
  },
  "payments.hint.pending": {
    fr: "Votre inscription n'est pas terminée. Reprenez-la là où vous l'aviez laissée.",
    en: "Your sign-up isn't finished. Pick it up where you left off.",
    es: "Tu registro no ha terminado. Retómalo donde lo dejaste.",
  },
  "payments.hint.active": {
    fr: "Vos événements et services payants peuvent être publiés.",
    en: "Your paid events and services can be published.",
    es: "Tus eventos y servicios de pago pueden publicarse.",
  },
  "payments.hint.restricted": {
    fr: "Stripe a besoin d'informations complémentaires. Ouvrez Stripe pour les fournir.",
    en: "Stripe needs more information. Open Stripe to provide it.",
    es: "Stripe necesita más información. Abre Stripe para proporcionarla.",
  },
  "payments.connect": {
    fr: "Créer mon compte Stripe",
    en: "Create my Stripe account",
    es: "Crear mi cuenta Stripe",
  },
  "payments.continue": {
    fr: "Continuer sur Stripe",
    en: "Continue on Stripe",
    es: "Continuar en Stripe",
  },
  "payments.refresh": {
    fr: "Actualiser le statut",
    en: "Refresh status",
    es: "Actualizar el estado",
  },
  "payments.terms": {
    fr: "Vos conditions",
    en: "Your terms",
    es: "Tus condiciones",
  },
  "payments.terms.partner": {
    fr: "Commission New Here : {rate} % du montant HT. Les frais Stripe sont à votre charge.",
    en: "New Here commission: {rate}% of the amount before VAT. Stripe fees are yours.",
    es: "Comisión de New Here: {rate} % del importe sin IVA. Las comisiones de Stripe corren a tu cargo.",
  },
  "payments.terms.newhere": {
    fr: "Commission New Here : {rate} % du montant HT, frais Stripe inclus.",
    en: "New Here commission: {rate}% of the amount before VAT, Stripe fees included.",
    es: "Comisión de New Here: {rate} % del importe sin IVA, comisiones de Stripe incluidas.",
  },
  "payments.terms.payout": {
    fr: "Les fonds d'un événement vous sont versés 7 jours après sa tenue.",
    en: "An event's funds are paid out to you 7 days after it takes place.",
    es: "Los fondos de un evento se te abonan 7 días después de su celebración.",
  },
} satisfies Messages;
