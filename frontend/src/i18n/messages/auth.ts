import type { Messages } from "../types";

/** Sign in, sign up, password reset, and the subscription gate that stands between them and the app. */
export const auth = {
  "auth.login.title": { fr: "Connexion", en: "Sign in", es: "Iniciar sesión" },
  "auth.login.submit": { fr: "Se connecter", en: "Sign in", es: "Iniciar sesión" },
  "auth.login.forgot": {
    fr: "Mot de passe oublié ?",
    en: "Forgot your password?",
    es: "¿Has olvidado tu contraseña?",
  },
  "auth.login.noAccount": { fr: "Pas de compte ?", en: "No account yet?", es: "¿Aún no tienes cuenta?" },
  "auth.login.createAccount": {
    fr: "Créer un compte",
    en: "Create an account",
    es: "Crear una cuenta",
  },
  "auth.login.apiRefused": {
    fr: "Authentifié, mais l'API a refusé la session. Réessaie dans un instant ou contacte NewHere.",
    en: "Authenticated, but the API refused the session. Try again shortly or contact NewHere.",
    es: "Autenticado, pero la API ha rechazado la sesión. Inténtalo de nuevo o contacta con NewHere.",
  },

  "auth.register.title": { fr: "Créer un compte", en: "Create an account", es: "Crear una cuenta" },
  "auth.register.submit": { fr: "Créer mon compte", en: "Create my account", es: "Crear mi cuenta" },
  "auth.register.haveAccount": {
    fr: "Déjà un compte ?",
    en: "Already have an account?",
    es: "¿Ya tienes cuenta?",
  },
  "auth.register.signIn": { fr: "Se connecter", en: "Sign in", es: "Iniciar sesión" },
  "auth.register.displayName": { fr: "Prénom et nom", en: "First and last name", es: "Nombre y apellidos" },

  "auth.register.passwordPlaceholder": {
    fr: "Mot de passe (6 caractères minimum)",
    en: "Password (6 characters minimum)",
    es: "Contraseña (mínimo 6 caracteres)",
  },
  "auth.register.apiRefused": {
    fr: "Compte créé, mais l'API a refusé la session. Réessaie dans un instant ou contacte NewHere.",
    en: "Account created, but the API refused the session. Try again shortly or contact NewHere.",
    es: "Cuenta creada, pero la API ha rechazado la sesión. Inténtalo de nuevo o contacta con NewHere.",
  },
  "auth.reset.checkingLink": {
    fr: "Vérification du lien…",
    en: "Checking the link…",
    es: "Comprobando el enlace…",
  },
  "auth.reset.resend": {
    fr: "Renvoyer un lien",
    en: "Send a new link",
    es: "Enviar otro enlace",
  },
  "auth.reset.detail": {
    fr: "Choisis un nouveau mot de passe pour ton compte.",
    en: "Choose a new password for your account.",
    es: "Elige una nueva contraseña para tu cuenta.",
  },
  "auth.reset.placeholder": {
    fr: "Nouveau mot de passe (6 caractères minimum)",
    en: "New password (6 characters minimum)",
    es: "Nueva contraseña (mínimo 6 caracteres)",
  },
  "auth.forgot.title": {
    fr: "Mot de passe oublié",
    en: "Forgotten password",
    es: "Contraseña olvidada",
  },
  "auth.forgot.detail": {
    fr: "Indique ton email : on t'envoie un lien pour choisir un nouveau mot de passe.",
    en: "Enter your email and we'll send you a link to pick a new password.",
    es: "Indica tu correo y te enviaremos un enlace para elegir una nueva contraseña.",
  },
  "auth.forgot.submit": { fr: "Envoyer le lien", en: "Send the link", es: "Enviar el enlace" },
  "auth.forgot.sent": {
    fr: "Si un compte existe pour cette adresse, un email vient de partir.",
    en: "If an account exists for that address, an email is on its way.",
    es: "Si existe una cuenta con esa dirección, el correo ya va en camino.",
  },
  "auth.forgot.backToLogin": {
    fr: "Retour à la connexion",
    en: "Back to sign in",
    es: "Volver al inicio de sesión",
  },
  "auth.reset.title": {
    fr: "Nouveau mot de passe",
    en: "New password",
    es: "Nueva contraseña",
  },
  "auth.reset.submit": {
    fr: "Enregistrer le mot de passe",
    en: "Save password",
    es: "Guardar contraseña",
  },
  "auth.reset.done": {
    fr: "Mot de passe mis à jour. Tu peux te connecter.",
    en: "Password updated. You can sign in now.",
    es: "Contraseña actualizada. Ya puedes iniciar sesión.",
  },
  "auth.reset.invalidLink": {
    fr: "Ce lien est invalide ou a expiré. Redemande un email de réinitialisation.",
    en: "This link is invalid or has expired. Request a new reset email.",
    es: "Este enlace no es válido o ha caducado. Solicita otro correo de restablecimiento.",
  },

  // --- Subscription gate (ADR-016) ---
  "gate.subscription.title": {
    fr: "Abonnement requis",
    en: "Subscription required",
    es: "Suscripción necesaria",
  },
  "gate.subscription.detail": {
    fr: "NewHere est réservé aux abonné·es : événements, rencontres après l'événement et avantages partenaires. Sans engagement, résiliable à tout moment.",
    en: "NewHere is for members: events, post-event connections and partner benefits. No commitment, cancel any time.",
    es: "NewHere es para suscriptores: eventos, encuentros tras el evento y ventajas de socios. Sin compromiso, puedes cancelar cuando quieras.",
  },
} satisfies Messages;
