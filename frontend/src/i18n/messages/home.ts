import type { Messages } from "../types";

/** Public home page of the app (ADR-112): what New Here offers, sign-up and sign-in. */
export const home = {
  "home.title": {
    fr: "Sentez-vous chez vous à Montpellier",
    en: "Feel at home in Montpellier",
    es: "Siéntete en casa en Montpellier",
  },
  "home.sub": {
    fr: "New Here vous aide à vous installer et à créer des liens dans votre nouvelle ville : services pratiques, événements et bons plans, réunis dans une seule app.",
    en: "New Here helps you settle in and meet people in your new city: practical services, events and local deals, all in one app.",
    es: "New Here te ayuda a instalarte y a crear vínculos en tu nueva ciudad: servicios prácticos, eventos y buenos planes, todo en una sola app.",
  },
  "home.photoAlt": {
    fr: "Un groupe souriant autour d'une grande table lors d'une rencontre New Here",
    en: "A smiling group around a long table at a New Here meetup",
    es: "Un grupo sonriente alrededor de una mesa larga en un encuentro New Here",
  },
  "home.benefits": {
    fr: "Ce que propose New Here",
    en: "What New Here offers",
    es: "Lo que ofrece New Here",
  },
  "home.settle.title": { fr: "S'installer", en: "Settle in", es: "Instalarte" },
  "home.settle.text": {
    fr: "Trouvez les services et les conseils utiles à votre arrivée.",
    en: "Find the services and advice you need when you arrive.",
    es: "Encuentra los servicios y consejos útiles para tu llegada.",
  },
  "home.meet.title": {
    fr: "Rencontrer",
    en: "Meet people",
    es: "Conocer gente",
  },
  "home.meet.text": {
    fr: "Participez à des événements et faites connaissance sur place.",
    en: "Join events and get to know people there.",
    es: "Participa en eventos y conoce gente allí mismo.",
  },
  "home.explore.title": { fr: "Découvrir", en: "Explore", es: "Descubrir" },
  "home.explore.text": {
    fr: "Explorez la ville et profitez des bons plans de nos partenaires.",
    en: "Explore the city and enjoy deals from our partners.",
    es: "Explora la ciudad y disfruta de los buenos planes de nuestros socios.",
  },
  "home.auth.label": {
    fr: "Accès à votre compte",
    en: "Your account",
    es: "Acceso a tu cuenta",
  },
  "home.auth.signup": { fr: "S'inscrire", en: "Sign up", es: "Registrarse" },
  "home.auth.signin": {
    fr: "Se connecter",
    en: "Sign in",
    es: "Iniciar sesión",
  },
  "home.auth.signupTitle": {
    fr: "Créez votre compte gratuit",
    en: "Create your free account",
    es: "Crea tu cuenta gratuita",
  },
  "home.auth.signinTitle": {
    fr: "Heureux de vous revoir",
    en: "Good to see you again",
    es: "Nos alegra verte de nuevo",
  },
  "home.auth.link": {
    fr: "Recevoir un lien par email",
    en: "Get a link by email",
    es: "Recibir un enlace por email",
  },
  "home.auth.needEmail": {
    fr: "Saisissez votre email pour recevoir le lien.",
    en: "Enter your email to receive the link.",
    es: "Introduce tu email para recibir el enlace.",
  },
  "home.auth.needConsent": {
    fr: "Cochez les deux cases pour créer votre compte.",
    en: "Tick both boxes to create your account.",
    es: "Marca las dos casillas para crear tu cuenta.",
  },
  "home.auth.badCredentials": {
    fr: "Email ou mot de passe à vérifier. Vous pouvez aussi recevoir un lien par email.",
    en: "Please check your email and password. You can also get a link by email.",
    es: "Comprueba tu email y tu contraseña. También puedes recibir un enlace por email.",
  },
  "home.auth.sendFailed": {
    fr: "L'email n'est pas parti. Vérifiez l'adresse et réessayez dans une minute.",
    en: "The email could not be sent. Check the address and try again in a minute.",
    es: "No se pudo enviar el email. Comprueba la dirección e inténtalo en un minuto.",
  },
  "home.auth.codeForPassword": {
    fr: "Gardez cette page ouverte et saisissez le code : votre mot de passe sera enregistré.",
    en: "Keep this page open and enter the code: your password will then be saved.",
    es: "Mantén esta página abierta e introduce el código: así se guardará tu contraseña.",
  },
  "home.auth.passwordNotSaved": {
    fr: "Vous êtes connecté, mais le mot de passe n'a pas été enregistré. Choisissez-en un avec « Mot de passe oublié ? » sur l'écran de connexion.",
    en: "You are signed in, but the password was not saved. Set one with “Forgot your password?” on the sign-in screen.",
    es: "Has iniciado sesión, pero la contraseña no se guardó. Elige una con «¿Has olvidado tu contraseña?» en la pantalla de acceso.",
  },
} satisfies Messages;
