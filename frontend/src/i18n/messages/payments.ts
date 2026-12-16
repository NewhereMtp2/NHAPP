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
    fr: "Commission New Here : {rate} % du montant HT, plus les frais Stripe réels de chaque vente, TVA 20 % en sus. Si vous annulez un événement, commission et frais restent dus.",
    en: "New Here commission: {rate}% of the amount before VAT, plus the actual Stripe fee of each sale, plus 20% VAT. If you cancel an event, commission and fees remain due.",
    es: "Comisión de New Here: {rate} % del importe sin IVA, más la comisión real de Stripe de cada venta, IVA del 20 % aparte. Si cancelas un evento, la comisión y los gastos siguen siendo debidos.",
  },
  "payments.terms.newhere": {
    fr: "Commission New Here : {rate} % du montant HT, frais Stripe inclus, TVA 20 % en sus.",
    en: "New Here commission: {rate}% of the amount before VAT, Stripe fees included, plus 20% VAT.",
    es: "Comisión de New Here: {rate} % del importe sin IVA, comisiones de Stripe incluidas, IVA del 20 % aparte.",
  },
  "payments.terms.payout": {
    fr: "Les fonds d'un événement vous sont versés {days} jours après sa tenue.",
    en: "An event's funds are paid out to you {days} days after it takes place.",
    es: "Los fondos de un evento se te abonan {days} días después de su celebración.",
  },
  "payments.payouts": {
    fr: "Vos versements",
    en: "Your payouts",
    es: "Tus transferencias",
  },
  "payments.payouts.empty": {
    fr: "Aucun versement pour le moment.",
    en: "No payouts yet.",
    es: "Todavía no hay transferencias.",
  },
  "payments.payouts.tickets": {
    fr: "{count} billet(s)",
    en: "{count} ticket(s)",
    es: "{count} entrada(s)",
  },
  "payments.payout.status.pending": {
    fr: "En cours",
    en: "In progress",
    es: "En curso",
  },
  "payments.payout.status.paid": {
    fr: "Versé",
    en: "Paid",
    es: "Abonado",
  },
  "payments.payout.status.failed": {
    fr: "Échoué — nouvel essai au prochain versement",
    en: "Failed — retried with the next payout",
    es: "Fallido — se reintentará en la próxima transferencia",
  },
  "payments.payout.status.canceled": {
    fr: "Annulé — nouvel essai au prochain versement",
    en: "Canceled — retried with the next payout",
    es: "Cancelado — se reintentará en la próxima transferencia",
  },
  "payments.billingMissing": {
    fr: "Complétez vos informations de facturation dans votre profil (raison sociale, adresse, SIREN, n° de TVA) : sans elles, New Here ne peut pas vous adresser vos factures de commission.",
    en: "Complete your billing details in your profile (legal name, address, SIREN, VAT number): without them New Here can't send you your commission invoices.",
    es: "Completa tus datos de facturación en tu perfil (razón social, dirección, SIREN, n.º de IVA): sin ellos New Here no puede enviarte tus facturas de comisión.",
  },
  "payments.billingMissing.cta": {
    fr: "Compléter mon profil",
    en: "Complete my profile",
    es: "Completar mi perfil",
  },
  "payments.invoices": {
    fr: "Factures de commission",
    en: "Commission invoices",
    es: "Facturas de comisión",
  },
  "payments.invoices.empty": {
    fr: "Aucune facture pour le moment. Elles sont émises le 1er de chaque mois pour le mois précédent.",
    en: "No invoices yet. They are issued on the 1st of each month for the previous month.",
    es: "Todavía no hay facturas. Se emiten el día 1 de cada mes para el mes anterior.",
  },
  "payments.invoice.kind.invoice": {
    fr: "Facture",
    en: "Invoice",
    es: "Factura",
  },
  "payments.invoice.kind.credit_note": {
    fr: "Avoir",
    en: "Credit note",
    es: "Abono",
  },
  "payments.invoice.pdf": {
    fr: "PDF",
    en: "PDF",
    es: "PDF",
  },
} satisfies Messages;
