import type { Messages } from "../types";

/** The NewHere back-office: dashboard, content, members, moderation, payments, ingestion. */
export const admin = {
  // --- Dashboard ---
  "admin.dashboard.title": { fr: "Tableau de bord", en: "Dashboard", es: "Panel" },
  "admin.kpi.members": { fr: "Membres", en: "Members", es: "Miembros" },
  "admin.kpi.subscribers": { fr: "Abonnés actifs", en: "Active subscribers", es: "Suscriptores activos" },
  "admin.kpi.events": { fr: "Événements publiés", en: "Published events", es: "Eventos publicados" },
  "admin.kpi.offers": {
    fr: "Services & Produits publiés",
    en: "Published services & products",
    es: "Servicios y productos publicados",
  },
  "admin.kpi.offersHint": {
    fr: "NewHere et partenaires confondus.",
    en: "NewHere's and partners' combined.",
    es: "De NewHere y de los socios en conjunto.",
  },
  "admin.kpi.revenue30d": {
    fr: "Recettes billetterie (30 j, brut)",
    en: "Ticket revenue (30d, gross)",
    es: "Ingresos por entradas (30 d, bruto)",
  },
  "admin.kpi.matches": { fr: "Rencontres", en: "Matches", es: "Encuentros" },
  "admin.kpi.reportsOpen": {
    fr: "Signalements ouverts",
    en: "Open reports",
    es: "Denuncias abiertas",
  },
  "admin.kpi.toReview": { fr: "À valider", en: "To review", es: "Por revisar" },

  // --- Content lists ---
  "admin.events.title": { fr: "Événements", en: "Events", es: "Eventos" },
  "admin.events.new": { fr: "Nouvel événement", en: "New event", es: "Nuevo evento" },
  "admin.events.tab.all": { fr: "Tous", en: "All", es: "Todos" },
  "admin.events.tab.internal": { fr: "NewHere", en: "NewHere", es: "NewHere" },
  "admin.events.tab.partners": { fr: "Partenaires", en: "Partners", es: "Socios" },
  "admin.events.tab.imported": { fr: "Importés", en: "Imported", es: "Importados" },
  "admin.events.tab.review": { fr: "À valider", en: "To review", es: "Por revisar" },
  "admin.events.tab.archived": { fr: "Archivés", en: "Archived", es: "Archivados" },
  "admin.events.searchPlaceholder": {
    fr: "Rechercher un événement…",
    en: "Search an event…",
    es: "Buscar un evento…",
  },
  "admin.offers.title": {
    fr: "Services & Produits",
    en: "Services & products",
    es: "Servicios y productos",
  },
  "admin.offers.new": {
    fr: "Nouveau Service & Produit",
    en: "New service or product",
    es: "Nuevo servicio o producto",
  },
  "admin.events.emptyPending": {
    fr: "Aucun événement partenaire à valider",
    en: "No partner event to review",
    es: "Ningún evento de socio por revisar",
  },
  "admin.events.emptyPendingHint": {
    fr: "Les événements soumis par les partenaires arriveront ici.",
    en: "Events submitted by partners will land here.",
    es: "Aquí llegarán los eventos que envíen los socios.",
  },
  "admin.events.emptyHint": {
    fr: "Créez un premier événement NewHere avec le bouton ci-dessus.",
    en: "Create a first NewHere event with the button above.",
    es: "Crea un primer evento de NewHere con el botón de arriba.",
  },
  "admin.offers.pageTitle": {
    fr: "Services & Produits NewHere",
    en: "NewHere services & products",
    es: "Servicios y productos de NewHere",
  },
  "admin.offers.createTitle": {
    fr: "Nouveau Service & Produit NewHere",
    en: "New NewHere service or product",
    es: "Nuevo servicio o producto de NewHere",
  },
  "admin.offers.createDetail": {
    fr: "Publié directement par NewHere, sans partenaire.",
    en: "Published directly by NewHere, with no partner.",
    es: "Publicado directamente por NewHere, sin socio.",
  },
  "admin.offers.editTitle": {
    fr: "Modifier le Service & Produit",
    en: "Edit the service or product",
    es: "Editar el servicio o producto",
  },
  "admin.offers.editDetail": {
    fr: "Modifiez le titre, la description, le prix et l'avantage abonné·es.",
    en: "Edit the title, description, price and member benefit.",
    es: "Edita el título, la descripción, el precio y la ventaja para suscriptores.",
  },
  "admin.offers.created": {
    fr: "Service & Produit NewHere créé.",
    en: "NewHere service or product created.",
    es: "Servicio o producto de NewHere creado.",
  },
  "admin.offers.emptyPending": {
    fr: "Aucun Service & Produit partenaire à valider",
    en: "No partner service or product to review",
    es: "Ningún servicio o producto de socio por revisar",
  },
  "admin.offers.emptyPendingHint": {
    fr: "Les Services & Produits soumis par les partenaires arriveront ici.",
    en: "Services and products submitted by partners will land here.",
    es: "Aquí llegarán los servicios y productos que envíen los socios.",
  },
  "admin.offers.emptyHint": {
    fr: "Créez un premier Service & Produit NewHere avec le bouton ci-dessus.",
    en: "Create a first NewHere service or product with the button above.",
    es: "Crea un primer servicio o producto de NewHere con el botón de arriba.",
  },
  "admin.tab.active": { fr: "En cours", en: "Active", es: "Activos" },
  "admin.tab.pending": { fr: "À valider", en: "To review", es: "Por revisar" },
  "admin.tab.archived": { fr: "Archivés", en: "Archived", es: "Archivados" },
  "admin.pager.range": {
    fr: "{from}–{to} sur {total}",
    en: "{from}–{to} of {total}",
    es: "{from}–{to} de {total}",
  },
  "admin.featured": { fr: "À la une", en: "Featured", es: "Destacado" },
  "admin.column.date": { fr: "Date", en: "Date", es: "Fecha" },
  "admin.column.publisher": { fr: "Éditeur", en: "Publisher", es: "Editor" },
  "admin.column.registrations": { fr: "Inscrits", en: "Registered", es: "Inscritos" },
  "admin.column.indexed": { fr: "Indexé", en: "Indexed", es: "Indexado" },
  "admin.column.actions": { fr: "Actions", en: "Actions", es: "Acciones" },
  "admin.noDate": { fr: "Sans date", en: "No date", es: "Sin fecha" },

  // --- Moderation queue (ADR-072) ---
  "admin.review.title": { fr: "À valider", en: "To review", es: "Por revisar" },
  "admin.review.empty": {
    fr: "Rien à valider pour le moment.",
    en: "Nothing to review right now.",
    es: "Nada que revisar por ahora.",
  },
  "admin.review.approve": { fr: "Valider et publier", en: "Approve and publish", es: "Aprobar y publicar" },
  "admin.review.reject": { fr: "Refuser", en: "Reject", es: "Rechazar" },
  "admin.review.rejectReason": {
    fr: "Motif du refus (envoyé au partenaire)",
    en: "Rejection reason (sent to the partner)",
    es: "Motivo del rechazo (se envía al socio)",
  },
  "admin.review.approved": { fr: "Publié.", en: "Published.", es: "Publicado." },
  "admin.review.rejected": {
    fr: "Refusé, le partenaire est prévenu.",
    en: "Rejected, the partner has been notified.",
    es: "Rechazado, se ha avisado al socio.",
  },

  // --- Members (ADR-080) ---
  "admin.members.title": { fr: "Membres", en: "Members", es: "Miembros" },
  "admin.members.search": {
    fr: "Prénom, nom ou email…",
    en: "First name, last name or email…",
    es: "Nombre, apellidos o correo…",
  },
  "admin.members.empty": {
    fr: "Aucun membre ne correspond.",
    en: "No member matches.",
    es: "Ningún miembro coincide.",
  },
  "admin.members.open": { fr: "Ouvrir la fiche", en: "Open member sheet", es: "Abrir ficha" },
  "admin.member.since": { fr: "Membre depuis le {date}", en: "Member since {date}", es: "Miembro desde el {date}" },
  "admin.member.subscriptions": { fr: "Abonnements", en: "Subscriptions", es: "Suscripciones" },
  "admin.member.registrations": { fr: "Inscriptions", en: "Registrations", es: "Inscripciones" },
  "admin.member.matches": { fr: "Rencontres", en: "Connections", es: "Encuentros" },
  "admin.member.reports": { fr: "Signalements", en: "Reports", es: "Denuncias" },
  "admin.member.reportsFiled": { fr: "Déposés", en: "Filed", es: "Presentadas" },
  "admin.member.reportsAgainst": { fr: "Reçus", en: "Against", es: "Recibidas" },
  "admin.member.interests": { fr: "Centres d'intérêt", en: "Interests", es: "Intereses" },
  "admin.member.contact": { fr: "Coordonnées", en: "Contact details", es: "Datos de contacto" },
  "admin.member.noContact": {
    fr: "Aucune coordonnée renseignée.",
    en: "No contact details on file.",
    es: "No hay datos de contacto.",
  },
  "admin.member.displayedType": { fr: "Affiché", en: "Displayed", es: "Mostrado" },
  "admin.member.realTypes": { fr: "Choix réels", en: "Actual choices", es: "Elecciones reales" },
  "admin.member.suspend": { fr: "Suspendre le compte", en: "Suspend account", es: "Suspender la cuenta" },
  "admin.member.reinstate": { fr: "Réactiver le compte", en: "Reinstate account", es: "Reactivar la cuenta" },
  "admin.member.suspend.title": {
    fr: "Suspendre {name} ?",
    en: "Suspend {name}?",
    es: "¿Suspender a {name}?",
  },
  "admin.member.suspend.detail": {
    fr: "Cette personne ne pourra plus se connecter ni participer aux événements, et recevra un email l'en informant. La suspension est réversible.",
    en: "They will no longer be able to sign in or take part in events, and will receive an email saying so. Suspension can be undone.",
    es: "No podrá iniciar sesión ni participar en eventos, y recibirá un correo informándole. La suspensión es reversible.",
  },
  "admin.member.suspended.toast": {
    fr: "Compte suspendu.",
    en: "Account suspended.",
    es: "Cuenta suspendida.",
  },
  "admin.member.reinstated.toast": {
    fr: "Compte réactivé.",
    en: "Account reinstated.",
    es: "Cuenta reactivada.",
  },
  "admin.member.delete": { fr: "Supprimer le compte", en: "Delete account", es: "Eliminar la cuenta" },
  "admin.member.delete.title": {
    fr: "Supprimer définitivement le compte de {name} ?",
    en: "Permanently delete {name}'s account?",
    es: "¿Eliminar definitivamente la cuenta de {name}?",
  },
  "admin.member.delete.detail": {
    fr: "Le profil est anonymisé immédiatement et l'action est irréversible. Pour simplement couper l'accès, suspendez plutôt le compte.",
    en: "The profile is anonymized immediately and this cannot be undone. To simply cut off access, suspend the account instead.",
    es: "El perfil se anonimiza de inmediato y la acción es irreversible. Para solo cortar el acceso, suspende la cuenta.",
  },
  "admin.member.deleted.toast": {
    fr: "Compte supprimé et anonymisé.",
    en: "Account deleted and anonymized.",
    es: "Cuenta eliminada y anonimizada.",
  },

  // --- Reports queue (ADR-079) ---
  "admin.reports.title": { fr: "Signalements", en: "Reports", es: "Denuncias" },
  "admin.reports.tab.open": { fr: "À traiter", en: "Open", es: "Pendientes" },
  "admin.reports.tab.done": { fr: "Traités", en: "Handled", es: "Gestionadas" },
  "admin.reports.empty": {
    fr: "Aucun signalement à traiter. Tant mieux.",
    en: "No reports to handle. All good.",
    es: "No hay denuncias pendientes. Todo bien.",
  },
  "admin.reports.reportedBy": { fr: "Signalé par", en: "Reported by", es: "Denunciado por" },
  "admin.reports.otherReports": {
    fr: "{count} signalement au total contre ce compte|{count} signalements au total contre ce compte",
    en: "{count} report against this account in total|{count} reports against this account in total",
    es: "{count} denuncia contra esta cuenta en total|{count} denuncias contra esta cuenta en total",
  },
  "admin.reports.handle": { fr: "Traiter", en: "Handle", es: "Gestionar" },
  "admin.reports.action.dismiss": {
    fr: "Classer sans suite",
    en: "Dismiss",
    es: "Archivar sin más",
  },
  "admin.reports.action.warn": {
    fr: "Avertir le membre",
    en: "Warn the member",
    es: "Advertir al miembro",
  },
  "admin.reports.action.suspend": {
    fr: "Suspendre le compte",
    en: "Suspend the account",
    es: "Suspender la cuenta",
  },
  "admin.reports.note": {
    fr: "Note interne / motif communiqué",
    en: "Internal note / reason given",
    es: "Nota interna / motivo comunicado",
  },
  "admin.reports.noteHint": {
    fr: "Un avertissement ou une suspension envoie un email au membre ; ce motif y est repris.",
    en: "A warning or a suspension emails the member; this reason is included.",
    es: "Una advertencia o suspensión envía un correo al miembro; este motivo se incluye.",
  },
  "admin.reports.resolved": {
    fr: "Signalement traité.",
    en: "Report handled.",
    es: "Denuncia gestionada.",
  },
  "admin.reports.resolvedOn": {
    fr: "Traité le {date}",
    en: "Handled on {date}",
    es: "Gestionada el {date}",
  },

  // --- Payments ---
  "admin.payments.title": { fr: "Paiements", en: "Payments", es: "Pagos" },
  "admin.payments.tab.events": { fr: "Billetterie", en: "Ticketing", es: "Entradas" },
  "admin.payments.tab.subscriptions": { fr: "Abonnements", en: "Subscriptions", es: "Suscripciones" },
  "admin.payments.gross": { fr: "Brut", en: "Gross", es: "Bruto" },
  "admin.payments.refunded": { fr: "Remboursé", en: "Refunded", es: "Reembolsado" },
  "admin.payments.net": { fr: "Net", en: "Net", es: "Neto" },
  "admin.payments.periodEnd": { fr: "Fin de période", en: "Period ends", es: "Fin del periodo" },
  "admin.payments.staleRow": {
    fr: "La ligne en base indique encore « {stored} » : le balayage quotidien la clôturera.",
    en: "The stored row still reads “{stored}”: the daily sweep will close it.",
    es: "La fila almacenada aún indica «{stored}»: el barrido diario la cerrará.",
  },

  // --- Ingestion (ADR-036) ---
  "admin.ingest.title": { fr: "Événements importés", en: "Imported events", es: "Eventos importados" },
  "admin.ingest.importedOn": { fr: "Importé le {date}", en: "Imported on {date}", es: "Importado el {date}" },
  "admin.ingest.duplicateOf": {
    fr: "Doublon probable de",
    en: "Likely duplicate of",
    es: "Probable duplicado de",
  },
  "admin.ingest.similarity": {
    fr: "Similarité {score} %",
    en: "{score}% similar",
    es: "Similitud del {score} %",
  },
  "admin.ingest.pastHidden": {
    fr: "{count} candidat déjà passé est masqué|{count} candidats déjà passés sont masqués",
    en: "{count} candidate already in the past is hidden|{count} candidates already in the past are hidden",
    es: "{count} candidato ya pasado está oculto|{count} candidatos ya pasados están ocultos",
  },
  "admin.ingest.showPast": {
    fr: "Afficher les dates passées",
    en: "Show past dates",
    es: "Mostrar fechas pasadas",
  },
  "admin.ingest.editBeforePublish": {
    fr: "Corriger puis publier",
    en: "Edit then publish",
    es: "Corregir y publicar",
  },
  "admin.ingest.selectAll": { fr: "Tout sélectionner", en: "Select all", es: "Seleccionar todo" },
  "admin.ingest.approveSelected": {
    fr: "Valider la sélection ({count})",
    en: "Approve selection ({count})",
    es: "Aprobar la selección ({count})",
  },
  "admin.ingest.rejectSelected": {
    fr: "Refuser la sélection ({count})",
    en: "Reject selection ({count})",
    es: "Rechazar la selección ({count})",
  },
  "admin.ingest.bulkDone": {
    fr: "{count} candidat traité|{count} candidats traités",
    en: "{count} candidate handled|{count} candidates handled",
    es: "{count} candidato gestionado|{count} candidatos gestionados",
  },

  // --- Recommendations (ADR-069) ---
  "admin.reco.title": { fr: "Recommandations", en: "Recommendations", es: "Recomendaciones" },
  "admin.reco.compute": { fr: "Calculer les recommandations", en: "Compute recommendations", es: "Calcular recomendaciones" },
  "admin.reco.computing": { fr: "Calcul en cours…", en: "Computing…", es: "Calculando…" },
  "admin.reco.emptyBefore": {
    fr: "Lance un calcul pour voir, membre par membre, les événements que NewHere proposerait — et choisir ce qui part vraiment.",
    en: "Run a computation to see, member by member, the events NewHere would suggest — and choose what actually goes out.",
    es: "Lanza un cálculo para ver, miembro a miembro, los eventos que NewHere propondría, y elegir qué se envía realmente.",
  },
  "admin.reco.emptyAfter": {
    fr: "Aucune recommandation à proposer : il faut des membres avec des centres d'intérêt et des événements à venir.",
    en: "Nothing to recommend: it needs members with interests and upcoming events.",
    es: "Nada que recomendar: hacen falta miembros con intereses y eventos próximos.",
  },
  "admin.reco.computed": {
    fr: "{count} paire calculée.|{count} paires calculées.",
    en: "{count} pair computed.|{count} pairs computed.",
    es: "{count} par calculado.|{count} pares calculados.",
  },
  "admin.reco.send": { fr: "Envoyer la sélection", en: "Send selection", es: "Enviar la selección" },

  // --- Matching funnel (ADR-070) ---
  "admin.matching.title": { fr: "Rencontres", en: "Matching", es: "Encuentros" },
  "admin.matching.sendPrompts": { fr: "Lancer les emails", en: "Send the emails", es: "Enviar los correos" },
  "admin.matching.prompted": {
    fr: "Envoyés {sent}/{total}",
    en: "Sent {sent}/{total}",
    es: "Enviados {sent}/{total}",
  },
  "admin.matching.notPrompted": { fr: "Non envoyés", en: "Not sent", es: "Sin enviar" },
  "admin.matching.sent": { fr: "Envoyés", en: "Sent", es: "Enviados" },
  "admin.matching.sending": { fr: "Envoi…", en: "Sending…", es: "Enviando…" },
  "admin.matching.resend": { fr: "Relancer", en: "Send again", es: "Reenviar" },
  "admin.matching.sentToast": {
    fr: "{count} email de rencontres envoyé.|{count} emails de rencontres envoyés.",
    en: "{count} connections email sent.|{count} connections emails sent.",
    es: "{count} correo de encuentros enviado.|{count} correos de encuentros enviados.",
  },
  "admin.matching.nothingToSend": {
    fr: "Aucun envoi : tout le monde a déjà été notifié.",
    en: "Nothing sent: everyone has already been notified.",
    es: "No se ha enviado nada: ya se ha avisado a todos.",
  },
  "admin.matching.tab.byEvent": { fr: "Par événement", en: "By event", es: "Por evento" },
  "admin.matching.tab.matches": {
    fr: "Rencontres membres",
    en: "Member matches",
    es: "Encuentros de miembros",
  },
  "admin.matching.col.event": { fr: "Événement", en: "Event", es: "Evento" },
  "admin.matching.col.participants": { fr: "Participants", en: "Attendees", es: "Asistentes" },
  "admin.matching.col.matchable": { fr: "Matchables", en: "Matchable", es: "Emparejables" },
  "admin.matching.col.intents": { fr: "Intentions", en: "Intents", es: "Intenciones" },
  "admin.matching.col.matches": { fr: "Rencontres", en: "Matches", es: "Encuentros" },
  "admin.matching.col.conversion": { fr: "Conversion", en: "Conversion", es: "Conversión" },
  "admin.matching.col.emails": { fr: "Emails rencontres", en: "Connection emails", es: "Correos de encuentros" },
  "admin.matching.col.memberA": { fr: "Membre A", en: "Member A", es: "Miembro A" },
  "admin.matching.col.memberB": { fr: "Membre B", en: "Member B", es: "Miembro B" },
  "admin.matching.col.type": { fr: "Type", en: "Type", es: "Tipo" },
  "admin.matching.noParticipants": {
    fr: "Aucun participant.",
    en: "No attendees.",
    es: "Sin asistentes.",
  },
  "admin.matching.noMatches": {
    fr: "Aucune rencontre.",
    en: "No matches.",
    es: "Sin encuentros.",
  },
  "admin.anonymous": { fr: "anonyme", en: "anonymous", es: "anónimo" },
  "admin.matching.partial": { fr: "Partiel", en: "Partial", es: "Parcial" },

  // --- Activity ---
  "admin.activity.title": { fr: "Activité", en: "Activity", es: "Actividad" },
  "admin.activity.empty": {
    fr: "Rien ne s'est encore passé.",
    en: "Nothing has happened yet.",
    es: "Aún no ha pasado nada.",
  },
} satisfies Messages;
