import type { Messages } from "../types";

/** The member's own account: profile, interests, contact details, subscription, privacy. */
export const account = {
  "profile.eyebrow": { fr: "Ton profil", en: "Your profile", es: "Tu perfil" },
  "profile.title": { fr: "Mon", en: "My", es: "Mi" },
  "profile.accent": { fr: "compte", en: "account", es: "cuenta" },
  "profile.subtitle": {
    fr: "Ton profil personnel de membre — nom, photo, centres d'intérêt, abonnement. Si tu gères aussi une structure, sa fiche publique se modifie depuis l'espace Partenaire.",
    en: "Your personal member profile — name, photo, interests, subscription. If you also run a business, its public page is edited from the Partner area.",
    es: "Tu perfil personal de miembro: nombre, foto, intereses, suscripción. Si además gestionas un negocio, su ficha pública se edita desde el área de Socios.",
  },

  // --- Identity ---
  "profile.identity.title": {
    fr: "Mon profil",
    en: "My profile",
    es: "Mi perfil",
  },
  "profile.changePhoto": {
    fr: "Changer la photo",
    en: "Change photo",
    es: "Cambiar la foto",
  },
  "profile.photoHint": {
    fr: "Visible par les autres participant·es de tes événements.",
    en: "Visible to other attendees of your events.",
    es: "Visible para los demás asistentes a tus eventos.",
  },
  "profile.displayName": {
    fr: "Nom affiché",
    en: "Display name",
    es: "Nombre visible",
  },
  "profile.bio": { fr: "Bio", en: "Bio", es: "Biografía" },
  "profile.bioPlaceholder": {
    fr: "Quelques mots sur toi (visible sur ton profil public)…",
    en: "A few words about you (shown on your public profile)…",
    es: "Unas palabras sobre ti (se muestran en tu perfil público)…",
  },
  "profile.saved": {
    fr: "Profil enregistré.",
    en: "Profile saved.",
    es: "Perfil guardado.",
  },
  "profile.photoSaved": {
    fr: "Photo mise à jour.",
    en: "Photo updated.",
    es: "Foto actualizada.",
  },

  // --- Language ---
  "profile.language.title": { fr: "Langue", en: "Language", es: "Idioma" },
  "profile.language.detail": {
    fr: "Ta langue d'affichage et de tes notifications.",
    en: "The language of the app and of your notifications.",
    es: "El idioma de la app y de tus notificaciones.",
  },
  "profile.language.field": {
    fr: "Langue préférée",
    en: "Preferred language",
    es: "Idioma preferido",
  },
  "profile.language.saved": {
    fr: "Langue enregistrée.",
    en: "Language saved.",
    es: "Idioma guardado.",
  },

  // --- Interests ---
  "profile.interests.title": {
    fr: "Centres d'intérêt",
    en: "Interests",
    es: "Intereses",
  },
  "profile.interests.detail": {
    fr: "Tes catégories et tes tags servent à te recommander des événements et à te connecter aux bonnes personnes.",
    en: "Your categories and tags drive the events we recommend and the people we connect you with.",
    es: "Tus categorías y etiquetas determinan los eventos que te recomendamos y las personas con las que te conectamos.",
  },
  "profile.interests.categories": {
    fr: "Catégories (plusieurs choix possibles)",
    en: "Categories (pick as many as you like)",
    es: "Categorías (puedes elegir varias)",
  },
  "profile.interests.tags": {
    fr: "Tags libres",
    en: "Free tags",
    es: "Etiquetas libres",
  },
  "profile.interests.tagPlaceholder": {
    fr: "ex. musique live, vin nature…",
    en: "e.g. live music, natural wine…",
    es: "p. ej. música en directo, vino natural…",
  },
  "profile.interests.add": { fr: "Ajouter", en: "Add", es: "Añadir" },
  "profile.interests.remove": {
    fr: "Retirer {tag}",
    en: "Remove {tag}",
    es: "Quitar {tag}",
  },
  "profile.interests.saved": {
    fr: "Centres d'intérêt enregistrés.",
    en: "Interests saved.",
    es: "Intereses guardados.",
  },

  // --- Contact ---
  "profile.contact.title": {
    fr: "Mes coordonnées",
    en: "My contact details",
    es: "Mis datos de contacto",
  },
  "profile.contact.detail": {
    fr: "Révélées à tes rencontres selon ta préférence. Laisse un champ vide pour ne pas le partager.",
    en: "Revealed to your connections according to your preference. Leave a field empty to keep it private.",
    es: "Se revelan a tus encuentros según tu preferencia. Deja un campo vacío para no compartirlo.",
  },
  "profile.contact.phonePlaceholder": {
    fr: "Téléphone — ex. +33 6 12 34 56 78",
    en: "Phone — e.g. +33 6 12 34 56 78",
    es: "Teléfono — p. ej. +33 6 12 34 56 78",
  },
  "profile.contact.whatsappPlaceholder": {
    fr: "WhatsApp — ex. +33 6 12 34 56 78",
    en: "WhatsApp — e.g. +33 6 12 34 56 78",
    es: "WhatsApp — p. ej. +33 6 12 34 56 78",
  },
  "profile.contact.phoneHint": {
    fr: "Au format international, indicatif compris (+33 pour la France).",
    en: "In international format, country code included (+33 for France).",
    es: "En formato internacional, con prefijo de país (+33 para Francia).",
  },
  "profile.contact.telegramPlaceholder": {
    fr: "Telegram (@pseudo)",
    en: "Telegram (@handle)",
    es: "Telegram (@usuario)",
  },
  "profile.contact.instagramPlaceholder": {
    fr: "Instagram (@pseudo)",
    en: "Instagram (@handle)",
    es: "Instagram (@usuario)",
  },
  "profile.contact.visibility": {
    fr: "Visibilité",
    en: "Visibility",
    es: "Visibilidad",
  },
  "profile.contact.visibility.matches": {
    fr: "Visible par mes rencontres",
    en: "Visible to my connections",
    es: "Visible para mis encuentros",
  },
  "profile.contact.visibility.never": {
    fr: "Jamais",
    en: "Never",
    es: "Nunca",
  },
  "profile.contact.saved": {
    fr: "Coordonnées enregistrées.",
    en: "Contact details saved.",
    es: "Datos de contacto guardados.",
  },

  // --- Subscription ---
  "subscription.title": {
    fr: "Abonnement",
    en: "Subscription",
    es: "Suscripción",
  },
  "subscription.active": {
    fr: "Abonnement {plan} actif.",
    en: "{plan} subscription, active.",
    es: "Suscripción {plan}, activa.",
  },
  "subscription.renewsOn": {
    fr: "Prochain renouvellement le {date}.",
    en: "Renews on {date}.",
    es: "Se renueva el {date}.",
  },
  "subscription.cancelled": {
    fr: "Abonnement {plan} résilié.",
    en: "{plan} subscription cancelled.",
    es: "Suscripción {plan} cancelada.",
  },
  "subscription.accessUntil": {
    fr: "Accès maintenu jusqu'au {date}, sans renouvellement.",
    en: "Access continues until {date}, then it won't renew.",
    es: "Mantienes el acceso hasta el {date}, sin renovación.",
  },
  "subscription.noRenewal": {
    fr: "Il ne sera pas renouvelé.",
    en: "It won't be renewed.",
    es: "No se renovará.",
  },
  "subscription.cancel": {
    fr: "Résilier l'abonnement",
    en: "Cancel subscription",
    es: "Dar de baja la suscripción",
  },
  "subscription.confirmCancel.title": {
    fr: "Résilier ton abonnement ?",
    en: "Cancel your subscription?",
    es: "¿Dar de baja tu suscripción?",
  },
  "subscription.confirmCancel.detail": {
    fr: "Tu gardes l'accès jusqu'à la fin de la période déjà payée, puis il ne sera pas renouvelé. Tu pourras changer d'avis d'ici là.",
    en: "You keep access until the end of the period you've already paid for, then it won't renew. You can change your mind until then.",
    es: "Conservas el acceso hasta el final del periodo ya pagado y después no se renovará. Puedes cambiar de opinión hasta entonces.",
  },
  "subscription.cancelled.toast": {
    fr: "Abonnement résilié : accès maintenu jusqu'à la fin de la période en cours.",
    en: "Subscription cancelled: access continues to the end of the current period.",
    es: "Suscripción cancelada: mantienes el acceso hasta el final del periodo actual.",
  },
  "subscription.resume": {
    fr: "Reprendre mon abonnement",
    en: "Resume my subscription",
    es: "Reanudar mi suscripción",
  },
  "subscription.resumed.toast": {
    fr: "Abonnement repris : il sera renouvelé normalement.",
    en: "Subscription resumed: it will renew as usual.",
    es: "Suscripción reanudada: se renovará con normalidad.",
  },

  // --- Privacy (GDPR) ---
  "privacy.title": {
    fr: "Données & confidentialité",
    en: "Data & privacy",
    es: "Datos y privacidad",
  },
  "privacy.export": {
    fr: "Exporter mes données",
    en: "Export my data",
    es: "Exportar mis datos",
  },
  "privacy.exportHint": {
    fr: "Télécharge tout ce que NewHere sait de toi, au format JSON.",
    en: "Download everything NewHere knows about you, as JSON.",
    es: "Descarga todo lo que NewHere sabe de ti, en formato JSON.",
  },
  "privacy.delete": {
    fr: "Supprimer mon compte",
    en: "Delete my account",
    es: "Eliminar mi cuenta",
  },
  "privacy.deleteHint": {
    fr: "Suppression immédiate et définitive : ton profil est anonymisé. Les justificatifs comptables sont conservés sans lien avec ton identité.",
    en: "Immediate and permanent: your profile is anonymized. Accounting records are kept, unlinked from your identity.",
    es: "Inmediata y definitiva: tu perfil se anonimiza. Los justificantes contables se conservan sin vínculo con tu identidad.",
  },
  "privacy.exported": {
    fr: "Tes données ont été exportées : le fichier JSON vient d'être téléchargé.",
    en: "Your data has been exported: the JSON file has just downloaded.",
    es: "Tus datos se han exportado: el archivo JSON acaba de descargarse.",
  },
  "privacy.confirmDelete.title": {
    fr: "Supprimer définitivement ton compte ?",
    en: "Permanently delete your account?",
    es: "¿Eliminar definitivamente tu cuenta?",
  },
  "privacy.confirmDelete.detail": {
    fr: "Cette action est irréversible. Ton profil, tes inscriptions et tes rencontres sont anonymisés immédiatement.",
    en: "This can't be undone. Your profile, bookings and connections are anonymized immediately.",
    es: "Esta acción es irreversible. Tu perfil, tus inscripciones y tus encuentros se anonimizan de inmediato.",
  },
} satisfies Messages;
