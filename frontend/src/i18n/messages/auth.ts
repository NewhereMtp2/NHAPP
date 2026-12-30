import type { Messages } from "../types";

/** Sign in, sign up, password reset, and the subscription gate that stands between them and the app. */
export const auth = {
  "auth.login.title": { fr: "Connexion", en: "Sign in", es: "Iniciar sesión" },
  "auth.login.submit": {
    fr: "Se connecter",
    en: "Sign in",
    es: "Iniciar sesión",
  },
  "auth.login.forgot": {
    fr: "Mot de passe oublié ?",
    en: "Forgot your password?",
    es: "¿Has olvidado tu contraseña?",
  },
  "auth.login.noAccount": {
    fr: "Pas de compte ?",
    en: "No account yet?",
    es: "¿Aún no tienes cuenta?",
  },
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

  "auth.register.title": {
    fr: "Créer un compte",
    en: "Create an account",
    es: "Crear una cuenta",
  },
  "auth.register.submit": {
    fr: "Créer mon compte",
    en: "Create my account",
    es: "Crear mi cuenta",
  },
  "auth.register.haveAccount": {
    fr: "Déjà un compte ?",
    en: "Already have an account?",
    es: "¿Ya tienes cuenta?",
  },
  "auth.register.signIn": {
    fr: "Se connecter",
    en: "Sign in",
    es: "Iniciar sesión",
  },

  "auth.register.passwordPlaceholder": {
    fr: "Mot de passe (12 caractères minimum)",
    en: "Password (12 characters minimum)",
    es: "Contraseña (mínimo 12 caracteres)",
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
    fr: "Nouveau mot de passe (12 caractères minimum)",
    en: "New password (12 characters minimum)",
    es: "Nueva contraseña (mínimo 12 caracteres)",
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
  "auth.forgot.submit": {
    fr: "Envoyer le lien",
    en: "Send the link",
    es: "Enviar el enlace",
  },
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
  // ---- passwordless + consent (ADR-092) ----
  "auth.consent.adult": {
    fr: "J'ai 18 ans ou plus",
    en: "I am 18 or older",
    es: "Tengo 18 años o más",
  },
  "auth.consent.terms": {
    fr: "J'accepte les CGU et la politique de confidentialité",
    en: "I accept the terms of use and the privacy policy",
    es: "Acepto las condiciones de uso y la política de privacidad",
  },
  "auth.consent.cgu": {
    fr: "CGU",
    en: "Terms of use",
    es: "Condiciones de uso",
  },
  "auth.consent.privacy": {
    fr: "politique de confidentialité",
    en: "privacy policy",
    es: "política de privacidad",
  },
  "auth.consent.required": {
    fr: "La New Here App est réservée aux personnes majeures.",
    en: "The New Here App is for adults only.",
    es: "La New Here App está reservada a personas mayores de edad.",
  },
  "auth.consent.title": {
    fr: "Avant de continuer",
    en: "Before you continue",
    es: "Antes de continuar",
  },
  "auth.consent.continue": { fr: "Continuer", en: "Continue", es: "Continuar" },
  "auth.google": {
    fr: "Continuer avec Google",
    en: "Continue with Google",
    es: "Continuar con Google",
  },
  "auth.email.continue": {
    fr: "Continuer avec mon email",
    en: "Continue with my email",
    es: "Continuar con mi email",
  },
  "auth.email.send": {
    fr: "Recevoir mon lien de connexion",
    en: "Send my sign-in link",
    es: "Recibir mi enlace de acceso",
  },
  "auth.email.checkInbox": {
    fr: "Consultez votre boîte mail",
    en: "Check your inbox",
    es: "Revisa tu correo",
  },
  "auth.email.sentTo": {
    fr: "Nous avons envoyé un lien et un code à {email}. Cliquez sur le lien, ou saisissez le code ci-dessous.",
    en: "We sent a link and a code to {email}. Click the link, or enter the code below.",
    es: "Hemos enviado un enlace y un código a {email}. Haz clic en el enlace o introduce el código.",
  },
  "auth.email.code": {
    fr: "Code à 6 chiffres",
    en: "6-digit code",
    es: "Código de 6 cifras",
  },
  "auth.email.verify": { fr: "Valider", en: "Verify", es: "Validar" },
  "auth.email.resend": { fr: "Renvoyer", en: "Resend", es: "Reenviar" },
  "auth.email.resendIn": {
    fr: "Renvoyer dans {s} s",
    en: "Resend in {s}s",
    es: "Reenviar en {s} s",
  },
  "auth.email.changeEmail": {
    fr: "Changer d'adresse",
    en: "Use another address",
    es: "Usar otra dirección",
  },
  "auth.email.notReceived": {
    fr: "Pensez à vérifier vos spams, ou renvoyez l'email.",
    en: "Check your spam folder, or resend the email.",
    es: "Revisa tu carpeta de spam o reenvía el correo.",
  },
  "auth.email.wrongCode": {
    fr: "Ce code ne correspond pas. Vérifiez le dernier email reçu.",
    en: "This code doesn't match. Check the latest email you received.",
    es: "Este código no coincide. Revisa el último correo recibido.",
  },
  "auth.email.tooManyAttempts": {
    fr: "Pour votre sécurité, demandez un nouveau code.",
    en: "For your security, request a new code.",
    es: "Por tu seguridad, solicita un código nuevo.",
  },
  "auth.email.expired": {
    fr: "Ce lien a expiré. Recevez-en un nouveau en un clic.",
    en: "This link has expired. Get a new one in one click.",
    es: "Este enlace ha caducado. Recibe uno nuevo con un clic.",
  },
  "auth.email.getNew": {
    fr: "Recevoir un nouveau lien",
    en: "Get a new link",
    es: "Recibir un enlace nuevo",
  },
  "auth.callback.signingIn": {
    fr: "Connexion en cours…",
    en: "Signing you in…",
    es: "Iniciando sesión…",
  },
  "auth.login.withPassword": {
    fr: "Se connecter avec un mot de passe",
    en: "Sign in with a password",
    es: "Iniciar sesión con contraseña",
  },
  "auth.login.passwordHint": {
    fr: "Astuce : la prochaine fois, connectez-vous sans mot de passe avec le lien envoyé par email.",
    en: "Tip: next time, sign in without a password using the link we email you.",
    es: "Consejo: la próxima vez, inicia sesión sin contraseña con el enlace que te enviamos.",
  },
  // ---- password rule (ADR-112) ----
  "auth.password.rule": {
    fr: "12 caractères minimum, avec majuscule, minuscule, chiffre et caractère spécial (! ? @ #).",
    en: "At least 12 characters, with upper case, lower case, a digit and a special character (! ? @ #).",
    es: "Mínimo 12 caracteres, con mayúscula, minúscula, cifra y carácter especial (! ? @ #).",
  },
  "auth.password.missing": {
    fr: "Ajoutez encore : {list}.",
    en: "Still to add: {list}.",
    es: "Falta añadir: {list}.",
  },
  "auth.password.needLength": {
    fr: "12 caractères au total",
    en: "12 characters in total",
    es: "12 caracteres en total",
  },
  "auth.password.needUpper": {
    fr: "une majuscule",
    en: "an upper-case letter",
    es: "una mayúscula",
  },
  "auth.password.needLower": {
    fr: "une minuscule",
    en: "a lower-case letter",
    es: "una minúscula",
  },
  "auth.password.needDigit": {
    fr: "un chiffre",
    en: "a digit",
    es: "una cifra",
  },
  "auth.password.needSpecial": {
    fr: "un caractère spécial",
    en: "a special character",
    es: "un carácter especial",
  },
  "auth.password.show": { fr: "Afficher", en: "Show", es: "Mostrar" },
  "auth.password.hide": { fr: "Masquer", en: "Hide", es: "Ocultar" },
  "auth.or": { fr: "ou", en: "or", es: "o" },
  // ---- « Je ne trouve pas mon billet » ----
  "purchaseLink.open": {
    fr: "Je ne trouve pas mon billet",
    en: "I can't find my ticket",
    es: "No encuentro mi entrada",
  },
  "purchaseLink.intro": {
    fr: "Indiquez l'email utilisé lors de l'achat : nous y envoyons un code pour rattacher vos billets à ce compte.",
    en: "Enter the email used for the purchase: we'll send a code there to attach your tickets to this account.",
    es: "Indica el email usado en la compra: te enviaremos un código para vincular tus entradas a esta cuenta.",
  },
  "purchaseLink.email": {
    fr: "Email utilisé à l'achat",
    en: "Email used for the purchase",
    es: "Email usado en la compra",
  },
  "purchaseLink.send": {
    fr: "Envoyer le code",
    en: "Send the code",
    es: "Enviar el código",
  },
  "purchaseLink.confirm": { fr: "Rattacher", en: "Attach", es: "Vincular" },
  "purchaseLink.done": {
    fr: "{n} achat(s) rattaché(s) à votre compte.",
    en: "{n} purchase(s) attached to your account.",
    es: "{n} compra(s) vinculada(s) a tu cuenta.",
  },
  "purchaseLink.none": {
    fr: "Aucun achat trouvé avec cette adresse.",
    en: "No purchase found with this address.",
    es: "No se encontró ninguna compra con esta dirección.",
  },
} satisfies Messages;
