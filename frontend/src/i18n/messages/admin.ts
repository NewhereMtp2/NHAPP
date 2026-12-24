import type { Messages } from "../types";

/** The NewHere back-office: dashboard, content, members, moderation, payments, ingestion. */
export const admin = {
  // --- Dashboard ---
  "admin.dashboard.title": {
    fr: "Tableau de bord",
    en: "Dashboard",
    es: "Panel",
  },
  "admin.kpi.members": { fr: "Membres", en: "Members", es: "Miembros" },
  "admin.kpi.subscribers": {
    fr: "Abonnés actifs",
    en: "Active subscribers",
    es: "Suscriptores activos",
  },
  "admin.kpi.offers": {
    fr: "Services & Produits publiés",
    en: "Published services & products",
    es: "Servicios y productos publicados",
  },
  "admin.kpi.matches": { fr: "Rencontres", en: "Matches", es: "Encuentros" },

  "admin.group.members": {
    fr: "Membres & abonnements",
    en: "Members & subscriptions",
    es: "Miembros y suscripciones",
  },
  "admin.group.ticketRevenue": {
    fr: "Recettes billetterie",
    en: "Ticket revenue",
    es: "Ingresos por entradas",
  },
  "admin.group.events": { fr: "Événements", en: "Events", es: "Eventos" },
  "admin.group.offersMatching": {
    fr: "Services, produits & rencontres",
    en: "Services, products & connections",
    es: "Servicios, productos y encuentros",
  },
  "admin.group.ops": { fr: "Pilotage", en: "Operations", es: "Operaciones" },
  "admin.kpi.newMembers30d": {
    fr: "Nouveaux (30 j)",
    en: "New (30d)",
    es: "Nuevos (30 d)",
  },
  "admin.kpi.planSplit": {
    fr: "Mensuel / 6 mois",
    en: "Monthly / 6 months",
    es: "Mensual / 6 meses",
  },
  "admin.kpi.total": { fr: "Total", en: "Total", es: "Total" },
  "admin.kpi.last30d": {
    fr: "30 derniers jours",
    en: "Last 30 days",
    es: "Últimos 30 días",
  },
  "admin.kpi.published": { fr: "Publiés", en: "Published", es: "Publicados" },
  "admin.kpi.upcomingDates": {
    fr: "Dates à venir",
    en: "Upcoming dates",
    es: "Próximas fechas",
  },
  "admin.kpi.registrations": {
    fr: "Inscriptions",
    en: "Registrations",
    es: "Inscripciones",
  },
  "admin.kpi.attended": { fr: "Présent·es", en: "Attended", es: "Asistieron" },
  "admin.kpi.soldOut": { fr: "Complets", en: "Sold out", es: "Completos" },
  "admin.kpi.redemptions": {
    fr: "Utilisations",
    en: "Redemptions",
    es: "Usos",
  },
  "admin.kpi.intents": { fr: "Intentions", en: "Intents", es: "Intenciones" },
  "admin.kpi.ingestQueue": {
    fr: "File d'import",
    en: "Import queue",
    es: "Cola de importación",
  },
  "admin.kpi.duplicates": {
    fr: "Doublons",
    en: "Duplicates",
    es: "Duplicados",
  },
  "admin.kpi.reports": { fr: "Signalements", en: "Reports", es: "Denuncias" },
  "admin.kpi.notifications30d": {
    fr: "Notifs envoyées / échouées (30 j)",
    en: "Notifications sent / failed (30d)",
    es: "Notificaciones enviadas / fallidas (30 d)",
  },

  // --- Content lists ---
  "admin.events.title": { fr: "Événements", en: "Events", es: "Eventos" },
  "admin.events.new": {
    fr: "Nouvel événement",
    en: "New event",
    es: "Nuevo evento",
  },
  "admin.events.tab.all": { fr: "Tous", en: "All", es: "Todos" },
  "admin.events.tab.internal": { fr: "NewHere", en: "NewHere", es: "NewHere" },
  "admin.events.tab.partners": {
    fr: "Partenaires",
    en: "Partners",
    es: "Socios",
  },
  "admin.events.tab.imported": {
    fr: "Importés",
    en: "Imported",
    es: "Importados",
  },
  "admin.events.tab.review": {
    fr: "À valider",
    en: "To review",
    es: "Por revisar",
  },
  "admin.events.tab.archived": {
    fr: "Archivés",
    en: "Archived",
    es: "Archivados",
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
  "admin.events.createTitle": {
    fr: "Nouvel événement NewHere",
    en: "New NewHere event",
    es: "Nuevo evento de NewHere",
  },
  "admin.events.createDetail": {
    fr: "Publié directement par NewHere, sans partenaire.",
    en: "Published directly by NewHere, with no partner.",
    es: "Publicado directamente por NewHere, sin socio.",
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
  "admin.column.indexed": { fr: "Indexé", en: "Indexed", es: "Indexado" },
  "admin.noDate": { fr: "Sans date", en: "No date", es: "Sin fecha" },

  // --- Moderation queue (ADR-072) ---
  "admin.review.title": { fr: "À valider", en: "To review", es: "Por revisar" },
  "admin.review.empty": {
    fr: "Rien à valider pour le moment.",
    en: "Nothing to review right now.",
    es: "Nada que revisar por ahora.",
  },
  "admin.review.approve": {
    fr: "Valider et publier",
    en: "Approve and publish",
    es: "Aprobar y publicar",
  },
  "admin.review.rejectReason": {
    fr: "Motif du refus (envoyé au partenaire)",
    en: "Rejection reason (sent to the partner)",
    es: "Motivo del rechazo (se envía al socio)",
  },
  "admin.review.rejectTitle": {
    fr: "Refuser ce contenu",
    en: "Reject this content",
    es: "Rechazar este contenido",
  },
  "admin.review.rejectHint": {
    fr: "Le motif est envoyé au partenaire par email pour qu'il puisse corriger.",
    en: "The reason is emailed to the partner so they can fix it.",
    es: "El motivo se envía por correo al socio para que pueda corregirlo.",
  },
  "admin.review.approved": {
    fr: "Publié.",
    en: "Published.",
    es: "Publicado.",
  },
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
  "admin.members.searchHint": {
    fr: "Cherchez par prénom, nom ou email.",
    en: "Search by first name, last name or email.",
    es: "Busca por nombre, apellidos o correo.",
  },
  "admin.members.open": {
    fr: "Ouvrir la fiche",
    en: "Open member sheet",
    es: "Abrir ficha",
  },
  "admin.member.since": {
    fr: "Membre depuis le {date}",
    en: "Member since {date}",
    es: "Miembro desde el {date}",
  },
  "admin.member.subscriptions": {
    fr: "Abonnements",
    en: "Subscriptions",
    es: "Suscripciones",
  },
  "admin.member.registrations": {
    fr: "Inscriptions",
    en: "Registrations",
    es: "Inscripciones",
  },
  "admin.member.matches": {
    fr: "Rencontres",
    en: "Connections",
    es: "Encuentros",
  },
  "admin.member.reports": {
    fr: "Signalements",
    en: "Reports",
    es: "Denuncias",
  },
  "admin.member.reportsFiled": {
    fr: "Déposés",
    en: "Filed",
    es: "Presentadas",
  },
  "admin.member.reportsAgainst": {
    fr: "Reçus",
    en: "Against",
    es: "Recibidas",
  },
  "admin.member.interests": {
    fr: "Centres d'intérêt",
    en: "Interests",
    es: "Intereses",
  },
  "admin.member.contact": {
    fr: "Coordonnées",
    en: "Contact details",
    es: "Datos de contacto",
  },
  "admin.member.noContact": {
    fr: "Aucune coordonnée renseignée.",
    en: "No contact details on file.",
    es: "No hay datos de contacto.",
  },
  "admin.member.suspend": {
    fr: "Suspendre le compte",
    en: "Suspend account",
    es: "Suspender la cuenta",
  },
  "admin.member.reinstate": {
    fr: "Réactiver le compte",
    en: "Reinstate account",
    es: "Reactivar la cuenta",
  },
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
  "admin.member.delete": {
    fr: "Supprimer le compte",
    en: "Delete account",
    es: "Eliminar la cuenta",
  },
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

  // --- Event detail (show page) ---
  "admin.eventDetail.preview": {
    fr: "Aperçu",
    en: "Preview",
    es: "Vista previa",
  },
  "admin.eventDetail.occurrences": { fr: "Dates", en: "Dates", es: "Fechas" },
  "admin.eventDetail.noDates": {
    fr: "Aucune date.",
    en: "No dates.",
    es: "Sin fechas.",
  },
  "admin.eventDetail.scheduled": {
    fr: "Programmée",
    en: "Scheduled",
    es: "Programada",
  },
  "admin.eventDetail.cancelled": {
    fr: "Annulée",
    en: "Cancelled",
    es: "Cancelada",
  },
  "admin.eventDetail.netRevenue": {
    fr: "Revenu net",
    en: "Net revenue",
    es: "Ingresos netos",
  },
  "admin.eventDetail.totalRegistered": {
    fr: "Inscrit·es (total)",
    en: "Registered (total)",
    es: "Inscritos (total)",
  },
  "admin.eventDetail.manage": { fr: "Gérer", en: "Manage", es: "Gestionar" },
  "admin.eventDetail.attendees": {
    fr: "Inscrit·es",
    en: "Registered",
    es: "Inscritos",
  },
  "admin.eventDetail.noAttendees": {
    fr: "Aucun·e inscrit·e pour cette date.",
    en: "Nobody registered for this date.",
    es: "Nadie inscrito en esta fecha.",
  },
  "admin.eventDetail.memberDiscount": {
    fr: "−{pct} % abonné·es",
    en: "−{pct}% members",
    es: "−{pct} % suscriptores",
  },
  "admin.eventDetail.importedNotice": {
    fr: "Événement importé : NewHere ne le gère pas. Pas d'inscription ni de présence ici — les visiteurs s'inscrivent sur la page de l'organisateur.",
    en: "Imported event: NewHere doesn't run it. No registration or attendance here — visitors sign up on the organizer's page.",
    es: "Evento importado: NewHere no lo gestiona. Aquí no hay inscripciones ni asistencia; los visitantes se inscriben en la página del organizador.",
  },
  "admin.eventDetail.couponTitle": {
    fr: "Coupon de réduction",
    en: "Discount coupon",
    es: "Cupón de descuento",
  },
  "admin.eventDetail.couponDetail": {
    fr: "Un code applicable au paiement d'un billet de cet événement, en pourcentage ou en euros.",
    en: "A code that applies when paying for a ticket to this event, as a percentage or an amount.",
    es: "Un código que se aplica al pagar una entrada de este evento, en porcentaje o en euros.",
  },
  "admin.eventDetail.couponActive": {
    fr: "Coupon actif :",
    en: "Active coupon:",
    es: "Cupón activo:",
  },
  "admin.eventDetail.access": { fr: "Accès", en: "Access", es: "Acceso" },
  "admin.eventDetail.attendance": {
    fr: "Présence",
    en: "Attendance",
    es: "Asistencia",
  },
  "admin.eventDetail.refundsTitle": {
    fr: "Billets payés / à rembourser",
    en: "Paid tickets / to refund",
    es: "Entradas pagadas / por reembolsar",
  },
  "admin.eventDetail.refundsDetail": {
    fr: "Les références Stripe pour rembourser à la main depuis le tableau de bord Stripe.",
    en: "The Stripe references for refunding by hand from the Stripe dashboard.",
    es: "Las referencias de Stripe para reembolsar a mano desde el panel de Stripe.",
  },
  "admin.eventDetail.refunded": {
    fr: "Remboursé",
    en: "Refunded",
    es: "Reembolsado",
  },
  "admin.eventDetail.paid": { fr: "Payé", en: "Paid", es: "Pagado" },
  "admin.eventDetail.noStripeRef": {
    fr: "Référence Stripe indisponible (paiement hors Stripe ou mode test).",
    en: "No Stripe reference (payment outside Stripe, or test mode).",
    es: "Sin referencia de Stripe (pago fuera de Stripe o modo de prueba).",
  },

  // --- Two-factor (ADR-111) ---
  "admin.mfa.title": {
    fr: "Double authentification",
    en: "Two-factor authentication",
    es: "Autenticación en dos pasos",
  },
  "admin.mfa.enrollIntro": {
    fr: "Les comptes admin sont protégés par un second facteur. Scannez ce QR code avec une application d'authentification (Google Authenticator, 1Password, Authy…), puis saisissez le code à 6 chiffres affiché.",
    en: "Admin accounts are protected by a second factor. Scan this QR code with an authenticator app (Google Authenticator, 1Password, Authy…), then type the 6-digit code it shows.",
    es: "Las cuentas admin están protegidas por un segundo factor. Escanee este código QR con una aplicación de autenticación (Google Authenticator, 1Password, Authy…) y escriba el código de 6 cifras.",
  },
  "admin.mfa.qrAlt": {
    fr: "QR code de double authentification",
    en: "Two-factor QR code",
    es: "Código QR de autenticación",
  },
  "admin.mfa.secret": {
    fr: "Ou saisissez cette clé :",
    en: "Or type this key:",
    es: "O escriba esta clave:",
  },
  "admin.mfa.verifyIntro": {
    fr: "Saisissez le code à 6 chiffres de votre application d'authentification.",
    en: "Type the 6-digit code from your authenticator app.",
    es: "Escriba el código de 6 cifras de su aplicación de autenticación.",
  },
  "admin.mfa.code": {
    fr: "Code à 6 chiffres",
    en: "6-digit code",
    es: "Código de 6 cifras",
  },
  "admin.mfa.submit": {
    fr: "Valider",
    en: "Confirm",
    es: "Validar",
  },
  "admin.mfa.signOut": {
    fr: "Se déconnecter",
    en: "Sign out",
    es: "Cerrar sesión",
  },
  "admin.mfa.wrongCode": {
    fr: "Code incorrect ou expiré. Réessayez avec le code affiché.",
    en: "Wrong or expired code. Try again with the current code.",
    es: "Código incorrecto o caducado. Inténtelo con el código actual.",
  },

  // --- Partners ---
  "admin.partners.title": { fr: "Partenaires", en: "Partners", es: "Socios" },
  "admin.partners.search": {
    fr: "Nom, email ou code…",
    en: "Name, email or code…",
    es: "Nombre, correo o código…",
  },
  "admin.partners.code": {
    fr: "Code",
    en: "Code",
    es: "Código",
  },
  "admin.partners.copyLink": {
    fr: "Copier le lien",
    en: "Copy the link",
    es: "Copiar el enlace",
  },
  "admin.partners.linkCopied": {
    fr: "Lien copié",
    en: "Link copied",
    es: "Enlace copiado",
  },
  "admin.partners.type": {
    fr: "Type",
    en: "Type",
    es: "Tipo",
  },
  "admin.partners.type.partenaire": {
    fr: "Partenaire",
    en: "Partner",
    es: "Socio",
  },
  "admin.partners.type.city_connector": {
    fr: "City Connector",
    en: "City Connector",
    es: "City Connector",
  },
  "admin.partners.verified": {
    fr: "Vérifié",
    en: "Verified",
    es: "Verificado",
  },
  "admin.partners.status.to_invite": {
    fr: "À inviter",
    en: "To invite",
    es: "Por invitar",
  },
  "admin.partners.status.invited": {
    fr: "Invité",
    en: "Invited",
    es: "Invitado",
  },
  "admin.partners.status.active": {
    fr: "Actif",
    en: "Active",
    es: "Activo",
  },
  "admin.partners.status.suspended": {
    fr: "Suspendu",
    en: "Suspended",
    es: "Suspendido",
  },
  "admin.partners.status.archived": {
    fr: "Archivé",
    en: "Archived",
    es: "Archivado",
  },
  "admin.partners.col.partner": {
    fr: "Partenaire",
    en: "Partner",
    es: "Socio",
  },
  "admin.partners.col.status": {
    fr: "Statut",
    en: "Status",
    es: "Estado",
  },
  "admin.partners.col.offers": {
    fr: "Offres en ligne",
    en: "Live offers",
    es: "Ofertas en línea",
  },
  "admin.partners.col.participants": {
    fr: "Participants",
    en: "Participants",
    es: "Participantes",
  },
  "admin.partners.col.action": {
    fr: "Action",
    en: "Action",
    es: "Acción",
  },
  "admin.partners.do.invite": {
    fr: "Inviter",
    en: "Invite",
    es: "Invitar",
  },
  "admin.partners.do.remind": {
    fr: "Relancer",
    en: "Remind",
    es: "Recordar",
  },
  "admin.partners.do.manage": {
    fr: "Gérer",
    en: "Manage",
    es: "Gestionar",
  },
  "admin.partners.do.reactivate": {
    fr: "Réactiver",
    en: "Reactivate",
    es: "Reactivar",
  },
  "admin.partners.do.view": {
    fr: "Consulter",
    en: "View",
    es: "Consultar",
  },
  "admin.partners.filter.allStatuses": {
    fr: "Tous les statuts (hors archivés)",
    en: "All statuses (not archived)",
    es: "Todos los estados (sin archivados)",
  },
  "admin.partners.filter.allTypes": {
    fr: "Tous les types",
    en: "All types",
    es: "Todos los tipos",
  },
  "admin.partners.filter.period": {
    fr: "Période",
    en: "Period",
    es: "Periodo",
  },
  "admin.partners.filter.allTime": {
    fr: "Depuis toujours",
    en: "All time",
    es: "Desde siempre",
  },
  "admin.partners.filter.30days": {
    fr: "30 derniers jours",
    en: "Last 30 days",
    es: "Últimos 30 días",
  },
  "admin.partners.filter.12months": {
    fr: "12 derniers mois",
    en: "Last 12 months",
    es: "Últimos 12 meses",
  },
  "admin.partners.staleBanner": {
    fr: "{count} invitation sans réponse depuis plus de 7 jours|{count} invitations sans réponse depuis plus de 7 jours",
    en: "{count} invitation unanswered for over 7 days|{count} invitations unanswered for over 7 days",
    es: "{count} invitación sin respuesta desde hace más de 7 días|{count} invitaciones sin respuesta desde hace más de 7 días",
  },
  "admin.partners.remindAll": {
    fr: "Relancer tout",
    en: "Remind all",
    es: "Recordar todas",
  },
  "admin.partners.remindedAll": {
    fr: "{count} invitation relancée|{count} invitations relancées",
    en: "{count} invitation reminded|{count} invitations reminded",
    es: "{count} invitación recordada|{count} invitaciones recordadas",
  },
  "admin.partners.prev": {
    fr: "Précédent",
    en: "Previous",
    es: "Anterior",
  },
  "admin.partners.next": {
    fr: "Suivant",
    en: "Next",
    es: "Siguiente",
  },
  "admin.partners.pageOf": {
    fr: "Page {page} sur {pages}",
    en: "Page {page} of {pages}",
    es: "Página {page} de {pages}",
  },
  "admin.partners.invite.title": {
    fr: "Inviter un partenaire",
    en: "Invite a partner",
    es: "Invitar a un socio",
  },
  "admin.partners.invite.detail": {
    fr: "Le code partenaire est créé avec la fiche et ne change plus.",
    en: "The partner code is created with the partner and never changes.",
    es: "El código de socio se crea con la ficha y no cambia.",
  },
  "admin.partners.invite.codePreview": {
    fr: "Code partenaire :",
    en: "Partner code:",
    es: "Código de socio:",
  },
  "admin.partners.invite.email": {
    fr: "Email (facultatif)",
    en: "Email (optional)",
    es: "Correo (opcional)",
  },
  "admin.partners.invite.emailHint": {
    fr: "Sans email, vous obtenez un lien d'invitation à copier.",
    en: "Without an email you get an invitation link to copy.",
    es: "Sin correo, obtiene un enlace de invitación para copiar.",
  },
  "admin.partners.invite.submit": {
    fr: "Créer et inviter",
    en: "Create and invite",
    es: "Crear e invitar",
  },
  "admin.partners.invite.sent": {
    fr: "{name} est créé, l'invitation est partie par email.",
    en: "{name} is created and the invitation was emailed.",
    es: "{name} está creado y la invitación se envió por correo.",
  },
  "admin.partners.invite.linkOnly": {
    fr: "{name} est créé. Copiez le lien d'invitation et envoyez-le.",
    en: "{name} is created. Copy the invitation link and send it.",
    es: "{name} está creado. Copie el enlace de invitación y envíelo.",
  },
  "admin.partners.tab.members": {
    fr: "Membres et accès",
    en: "Members and access",
    es: "Miembros y acceso",
  },
  "admin.partners.tab.history": {
    fr: "Historique",
    en: "History",
    es: "Historial",
  },
  "admin.partners.invitations": {
    fr: "Invitations",
    en: "Invitations",
    es: "Invitaciones",
  },
  "admin.partners.openLink": {
    fr: "Lien ouvert (sans email)",
    en: "Open link (no email)",
    es: "Enlace abierto (sin correo)",
  },
  "admin.partners.inviteStatus.pending": {
    fr: "En attente",
    en: "Pending",
    es: "Pendiente",
  },
  "admin.partners.inviteStatus.accepted": {
    fr: "Acceptée",
    en: "Accepted",
    es: "Aceptada",
  },
  "admin.partners.inviteStatus.revoked": {
    fr: "Annulée",
    en: "Cancelled",
    es: "Cancelada",
  },
  "admin.partners.sentOn": {
    fr: "Envoyée le {date}",
    en: "Sent on {date}",
    es: "Enviada el {date}",
  },
  "admin.partners.remindedOn": {
    fr: "relancée le {date}",
    en: "reminded on {date}",
    es: "recordada el {date}",
  },
  "admin.partners.expiresOn": {
    fr: "expire le {date}",
    en: "expires on {date}",
    es: "caduca el {date}",
  },
  "admin.partners.remind": {
    fr: "Relancer",
    en: "Remind",
    es: "Recordar",
  },
  "admin.partners.reminded": {
    fr: "Invitation relancée",
    en: "Invitation reminded",
    es: "Invitación recordada",
  },
  "admin.partners.cancelInvite": {
    fr: "Annuler",
    en: "Cancel",
    es: "Cancelar",
  },
  "admin.partners.noHistory": {
    fr: "Aucune action enregistrée.",
    en: "No recorded action.",
    es: "Ninguna acción registrada.",
  },
  "admin.partners.suspend": {
    fr: "Suspendre",
    en: "Suspend",
    es: "Suspender",
  },
  "admin.partners.suspendTitle": {
    fr: "Suspendre {name} ?",
    en: "Suspend {name}?",
    es: "¿Suspender {name}?",
  },
  "admin.partners.suspendDetail": {
    fr: "Ses offres et événements sont masqués et son code est désactivé. Rien n'est annulé ni remboursé : les billets déjà vendus restent valables. L'autre associé est prévenu par email.",
    en: "Its offers and events are hidden and its code is deactivated. Nothing is cancelled or refunded: tickets already sold stay valid. The other partner is emailed.",
    es: "Sus ofertas y eventos se ocultan y su código se desactiva. Nada se cancela ni se reembolsa: las entradas vendidas siguen siendo válidas. El otro socio recibe un correo.",
  },
  "admin.partners.suspended": {
    fr: "{name} est suspendu.",
    en: "{name} is suspended.",
    es: "{name} está suspendido.",
  },
  "admin.partners.reactivate": {
    fr: "Réactiver",
    en: "Reactivate",
    es: "Reactivar",
  },
  "admin.partners.reactivated": {
    fr: "{name} est réactivé.",
    en: "{name} is reactivated.",
    es: "{name} está reactivado.",
  },
  "admin.partners.archive": {
    fr: "Archiver",
    en: "Archive",
    es: "Archivar",
  },
  "admin.partners.archiveTitle": {
    fr: "Archiver {name} ?",
    en: "Archive {name}?",
    es: "¿Archivar {name}?",
  },
  "admin.partners.archiveDetail": {
    fr: "Le partenaire quitte New Here : il sort de la liste, ses contenus sont masqués et son équipe perd l'accès au portail. Les dates à venir ne sont pas annulées : les billets vendus restent valables. Ne se réactive pas.",
    en: "The partner leaves New Here: it leaves the list, its content is hidden and its team loses portal access. Upcoming dates are not cancelled: sold tickets stay valid. Cannot be reactivated.",
    es: "El socio deja New Here: sale de la lista, su contenido se oculta y su equipo pierde el acceso al portal. Las fechas futuras no se cancelan: las entradas vendidas siguen siendo válidas. No se puede reactivar.",
  },
  "admin.partners.archived": {
    fr: "{name} est archivé.",
    en: "{name} is archived.",
    es: "{name} está archivado.",
  },
  "admin.partners.delete": {
    fr: "Supprimer définitivement",
    en: "Delete permanently",
    es: "Eliminar definitivamente",
  },
  "admin.partners.deleteTitle": {
    fr: "Supprimer définitivement {name} ?",
    en: "Permanently delete {name}?",
    es: "¿Eliminar definitivamente {name}?",
  },
  "admin.partners.deleteDetail": {
    fr: "Réservé à un partenaire créé par erreur : refusé s'il a un membre, une offre, une vente ou un utilisateur apporté. Archivez-le dans ce cas.",
    en: "Only for a partner created by mistake: refused if it has a member, an offer, a sale or a referred user. Archive it instead.",
    es: "Solo para un socio creado por error: se rechaza si tiene un miembro, una oferta, una venta o un usuario aportado. En ese caso, archívelo.",
  },
  "admin.partners.deleted": {
    fr: "{name} est supprimé.",
    en: "{name} is deleted.",
    es: "{name} está eliminado.",
  },
  "admin.partners.action.partner_created": {
    fr: "Création",
    en: "Created",
    es: "Creación",
  },
  "admin.partners.action.partner_invited": {
    fr: "Invitation envoyée",
    en: "Invitation sent",
    es: "Invitación enviada",
  },
  "admin.partners.action.partner_invitation_reminded": {
    fr: "Invitation relancée",
    en: "Invitation reminded",
    es: "Invitación recordada",
  },
  "admin.partners.action.partner_invitation_cancelled": {
    fr: "Invitation annulée",
    en: "Invitation cancelled",
    es: "Invitación cancelada",
  },
  "admin.partners.action.partner_suspended": {
    fr: "Suspension",
    en: "Suspended",
    es: "Suspensión",
  },
  "admin.partners.action.partner_reactivated": {
    fr: "Réactivation",
    en: "Reactivated",
    es: "Reactivación",
  },
  "admin.partners.action.partner_archived": {
    fr: "Archivage",
    en: "Archived",
    es: "Archivo",
  },
  "admin.partners.action.partner_type_changed": {
    fr: "Type modifié",
    en: "Type changed",
    es: "Tipo modificado",
  },
  "admin.partners.action.partner_verified": {
    fr: "Badge « Vérifié » accordé",
    en: "« Verified » badge granted",
    es: "Insignia « Verificado » concedida",
  },
  "admin.partners.action.partner_unverified": {
    fr: "Badge « Vérifié » retiré",
    en: "« Verified » badge removed",
    es: "Insignia « Verificado » retirada",
  },
  "admin.partners.action.partner_profile_edited": {
    fr: "Profil modifié par New Here",
    en: "Profile edited by New Here",
    es: "Perfil modificado por New Here",
  },
  "admin.partners.namePlaceholder": {
    fr: "Nom du partenaire",
    en: "Partner name",
    es: "Nombre del socio",
  },
  "admin.partners.editProfile": {
    fr: "Modifier la fiche",
    en: "Edit the page",
    es: "Editar la ficha",
  },
  "admin.partners.viewProfile": {
    fr: "Voir la fiche →",
    en: "View the page →",
    es: "Ver la ficha →",
  },
  "admin.partners.members": { fr: "Membres", en: "Members", es: "Miembros" },
  "admin.partners.noMembers": { fr: "aucun", en: "none", es: "ninguno" },
  "admin.partners.pendingInvites": {
    fr: "{count} invitation en attente|{count} invitations en attente",
    en: "{count} pending invitation|{count} pending invitations",
    es: "{count} invitación pendiente|{count} invitaciones pendientes",
  },
  "admin.partners.invitePlaceholder": {
    fr: "Email — laissez vide pour un lien seul",
    en: "Email — leave empty for a link only",
    es: "Correo: déjalo vacío para solo un enlace",
  },
  "admin.partners.generateInvite": {
    fr: "Générer une invitation",
    en: "Generate an invitation",
    es: "Generar una invitación",
  },
  "admin.partners.inviteLink": {
    fr: "Lien d'invitation",
    en: "Invitation link",
    es: "Enlace de invitación",
  },
  "admin.partners.inviteEmailed": {
    fr: "email envoyé",
    en: "email sent",
    es: "correo enviado",
  },
  "admin.partners.empty": {
    fr: "Aucun partenaire",
    en: "No partners",
    es: "Sin socios",
  },
  "admin.partners.emptyHint": {
    fr: "Créez un premier partenaire avec le formulaire ci-dessus, puis invitez-le.",
    en: "Create a first partner with the form above, then invite them.",
    es: "Crea un primer socio con el formulario de arriba y después invítalo.",
  },
  "admin.partners.sheetTitle": {
    fr: "Fiche partenaire",
    en: "Partner page",
    es: "Ficha del socio",
  },
  "admin.partners.sheetDetail": {
    fr: "La page publique du partenaire, telle que les membres la voient.",
    en: "The partner's public page, as members see it.",
    es: "La página pública del socio, tal como la ven los miembros.",
  },
  "admin.partners.saved": {
    fr: "Fiche partenaire enregistrée.",
    en: "Partner page saved.",
    es: "Ficha del socio guardada.",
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
  "admin.reports.emptyHint": {
    fr: "Les signalements déposés par les membres arriveront ici, avec de quoi trancher.",
    en: "Reports filed by members will land here, with everything you need to decide.",
    es: "Aquí llegarán las denuncias de los miembros, con todo lo necesario para decidir.",
  },
  "admin.reports.reportedBy": {
    fr: "Signalé par",
    en: "Reported by",
    es: "Denunciado por",
  },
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
  "admin.payments.tab.events": {
    fr: "Billetterie",
    en: "Ticketing",
    es: "Entradas",
  },
  "admin.eventDetail.refund": {
    fr: "Rembourser",
    en: "Refund",
    es: "Reembolsar",
  },
  "admin.eventDetail.confirmRefund.title": {
    fr: "Rembourser ce billet ?",
    en: "Refund this ticket?",
    es: "¿Reembolsar esta entrada?",
  },
  "admin.partnerCaused.label": {
    fr: "À la demande du partenaire",
    en: "At the partner's request",
    es: "A petición del socio",
  },
  "admin.partnerCaused.hint": {
    fr: "Pour une vente partenaire, New Here garde sa commission et ses frais de paiement : le partenaire les supporte. Sinon, New Here les rend.",
    en: "On a partner sale, New Here keeps its commission and payment fee: the partner bears them. Otherwise New Here gives them back.",
    es: "En una venta de socio, New Here conserva su comisión y sus gastos de pago: los asume el socio. Si no, New Here los devuelve.",
  },
  "admin.eventDetail.confirmRefund.detail": {
    fr: "{amount} sera rendu à {who} via Stripe, et la place sera libérée. L'opération n'est pas annulable depuis NewHere.",
    en: "{amount} will be returned to {who} via Stripe and the seat will be released. This cannot be undone from NewHere.",
    es: "Se devolverán {amount} a {who} mediante Stripe y la plaza quedará libre. No se puede deshacer desde NewHere.",
  },
  "admin.eventDetail.refunded.toast": {
    fr: "Remboursement effectué.",
    en: "Refund issued.",
    es: "Reembolso realizado.",
  },
  "admin.payments.tab.breakdown": {
    fr: "Ventilation",
    en: "Breakdown",
    es: "Desglose",
  },
  "admin.payments.groupBy": {
    fr: "Regrouper par",
    en: "Group by",
    es: "Agrupar por",
  },
  "admin.payments.byPartner": { fr: "Partenaire", en: "Partner", es: "Socio" },
  "admin.payments.byMonth": { fr: "Mois", en: "Month", es: "Mes" },
  "admin.payments.until": { fr: "Jusqu'au", en: "Until", es: "Hasta el" },
  "admin.payments.orders": { fr: "Commandes", en: "Orders", es: "Pedidos" },
  "admin.payments.netOverPeriod": {
    fr: "Net sur la période",
    en: "Net over the period",
    es: "Neto del periodo",
  },
  "admin.payments.tab.subscriptions": {
    fr: "Abonnements",
    en: "Subscriptions",
    es: "Suscripciones",
  },
  "admin.payments.gross": { fr: "Brut", en: "Gross", es: "Bruto" },
  "admin.payments.refunded": {
    fr: "Remboursé",
    en: "Refunded",
    es: "Reembolsado",
  },
  "admin.payments.net": { fr: "Net", en: "Net", es: "Neto" },
  "admin.payments.periodEnd": {
    fr: "Fin de période",
    en: "Period ends",
    es: "Fin del periodo",
  },
  "admin.payments.staleRow": {
    fr: "La ligne en base indique encore « {stored} » : le balayage quotidien la clôturera.",
    en: "The stored row still reads “{stored}”: the daily sweep will close it.",
    es: "La fila almacenada aún indica «{stored}»: el barrido diario la cerrará.",
  },

  "admin.payments.grossTickets": {
    fr: "Brut billetterie",
    en: "Gross ticketing",
    es: "Bruto de entradas",
  },
  "admin.payments.gross30d": {
    fr: "Brut 30 j",
    en: "Gross 30d",
    es: "Bruto 30 d",
  },
  "admin.payments.tickets": { fr: "Billets", en: "Tickets", es: "Entradas" },
  "admin.payments.refundedShort": { fr: "Remb.", en: "Refunded", es: "Reemb." },
  "admin.payments.noSales": {
    fr: "Aucune vente.",
    en: "No sales.",
    es: "Sin ventas.",
  },
  "admin.payments.noSubscriptions": {
    fr: "Aucun abonnement.",
    en: "No subscriptions.",
    es: "Sin suscripciones.",
  },
  "admin.payments.plan": { fr: "Formule", en: "Plan", es: "Plan" },
  "admin.payments.promo": {
    fr: "Code promo",
    en: "Promo code",
    es: "Código promocional",
  },
  "admin.payments.breakdown": {
    fr: "Abonnements",
    en: "Subscriptions",
    es: "Suscripciones",
  },

  "admin.audit.empty": {
    fr: "Aucune action enregistrée.",
    en: "No action recorded.",
    es: "Ninguna acción registrada.",
  },

  // --- Activity feed (ADR-068) ---
  "admin.activity.detail": {
    fr: "Les moments clés du système, à grosses mailles.",
    en: "The system's key moments, at a coarse grain.",
    es: "Los momentos clave del sistema, a grandes rasgos.",
  },
  "admin.activity.emptyHint": {
    fr: "Les inscriptions, paiements, rencontres et actions récentes apparaîtront ici.",
    en: "Recent registrations, payments, connections and actions will show up here.",
    es: "Aquí aparecerán las inscripciones, pagos, encuentros y acciones recientes.",
  },
  "admin.activity.filter.all": { fr: "Tout", en: "All", es: "Todo" },
  "admin.activity.filter.subscriptions": {
    fr: "Abonnements",
    en: "Subscriptions",
    es: "Suscripciones",
  },
  "admin.activity.filter.registrations": {
    fr: "Inscriptions",
    en: "Registrations",
    es: "Inscripciones",
  },
  "admin.activity.filter.events": {
    fr: "Événements",
    en: "Events",
    es: "Eventos",
  },
  "admin.activity.filter.offers": {
    fr: "Services & Produits",
    en: "Services & products",
    es: "Servicios y productos",
  },
  "admin.activity.filter.partners": {
    fr: "Partenaires",
    en: "Partners",
    es: "Socios",
  },
  "admin.activity.filter.matches": {
    fr: "Rencontres",
    en: "Connections",
    es: "Encuentros",
  },
  "admin.activity.filter.import": {
    fr: "Import",
    en: "Import",
    es: "Importación",
  },
  "admin.activity.filter.moderation": {
    fr: "Modération",
    en: "Moderation",
    es: "Moderación",
  },
  "activityType.subscription_started": {
    fr: "Abonnement",
    en: "Subscription",
    es: "Suscripción",
  },
  "activityType.free_registration": {
    fr: "Inscription",
    en: "Registration",
    es: "Inscripción",
  },
  "activityType.paid_order": { fr: "Achat", en: "Purchase", es: "Compra" },
  "activityType.event_approved": {
    fr: "Événement validé",
    en: "Event approved",
    es: "Evento aprobado",
  },
  "activityType.offer_created": {
    fr: "Service & Produit",
    en: "Service or product",
    es: "Servicio o producto",
  },
  "activityType.offer_redeemed": {
    fr: "Service & Produit utilisé",
    en: "Service or product used",
    es: "Servicio o producto usado",
  },
  "activityType.partner_onboarded": {
    fr: "Partenaire",
    en: "Partner",
    es: "Socio",
  },
  "activityType.match_intent_declared": {
    fr: "Intention",
    en: "Intent",
    es: "Intención",
  },
  "activityType.match_formed": {
    fr: "Rencontre",
    en: "Match",
    es: "Encuentro",
  },
  "activityType.user_reported": {
    fr: "Signalement",
    en: "Report",
    es: "Denuncia",
  },
  "activityType.account_deleted": { fr: "RGPD", en: "GDPR", es: "RGPD" },
  "activityType.scrape_started": {
    fr: "Import",
    en: "Import",
    es: "Importación",
  },
  "activityType.scrape_finished": {
    fr: "Import",
    en: "Import",
    es: "Importación",
  },
  "activityType.admin_action": {
    fr: "Action admin",
    en: "Admin action",
    es: "Acción de admin",
  },

  // --- Ingestion (ADR-036) ---
  "admin.ingest.title": {
    fr: "Événements importés",
    en: "Imported events",
    es: "Eventos importados",
  },
  "admin.ingest.importedOn": {
    fr: "Importé le {date}",
    en: "Imported on {date}",
    es: "Importado el {date}",
  },
  "admin.sources.title": {
    fr: "Sources d'import",
    en: "Import sources",
    es: "Fuentes de importación",
  },
  "admin.sources.detail": {
    fr: "Les sources configurées. Lancer une source est sans risque : les événements déjà importés sont ignorés, et les nouveaux candidats arrivent dans la file à valider.",
    en: "The configured sources. Running one is safe: already-imported events are skipped, and new candidates land in the review queue.",
    es: "Las fuentes configuradas. Lanzar una es seguro: los eventos ya importados se ignoran y los nuevos candidatos van a la cola de revisión.",
  },
  "admin.sources.queueLink": {
    fr: "File à valider",
    en: "Review queue",
    es: "Cola de revisión",
  },
  "admin.sources.source": { fr: "Source", en: "Source", es: "Fuente" },
  "admin.sources.type": { fr: "Type", en: "Type", es: "Tipo" },
  "admin.sources.schedule": {
    fr: "Planification",
    en: "Schedule",
    es: "Programación",
  },
  "admin.sources.lastRun": {
    fr: "Dernier lancement",
    en: "Last run",
    es: "Última ejecución",
  },
  "admin.sources.never": { fr: "jamais", en: "never", es: "nunca" },
  "admin.sources.imported": {
    fr: "Importés",
    en: "Imported",
    es: "Importados",
  },
  "admin.sources.awaitingCount": {
    fr: "{count} à valider",
    en: "{count} to review",
    es: "{count} por revisar",
  },
  "admin.sources.run": { fr: "Lancer", en: "Run", es: "Lanzar" },
  "admin.sources.running": {
    fr: "Lancement…",
    en: "Running…",
    es: "Lanzando…",
  },
  "admin.sources.active": { fr: "Active", en: "Active", es: "Activa" },
  "admin.sources.inactive": { fr: "Inactive", en: "Inactive", es: "Inactiva" },
  "admin.sources.empty": {
    fr: "Aucune source configurée.",
    en: "No source configured.",
    es: "Ninguna fuente configurada.",
  },
  "admin.sources.ranToast": {
    fr: "{count} nouvel événement ajouté à la file.|{count} nouveaux événements ajoutés à la file.",
    en: "{count} new event added to the queue.|{count} new events added to the queue.",
    es: "{count} nuevo evento añadido a la cola.|{count} nuevos eventos añadidos a la cola.",
  },
  "admin.sources.upToDate": {
    fr: "Aucun nouvel événement — déjà à jour.",
    en: "No new event — already up to date.",
    es: "Ningún evento nuevo: ya está al día.",
  },
  "admin.ingest.queueTitle": {
    fr: "Événements importés à valider",
    en: "Imported events to review",
    es: "Eventos importados por revisar",
  },
  "admin.ingest.queueEmpty": {
    fr: "File vide — rien à valider.",
    en: "Queue empty — nothing to review.",
    es: "Cola vacía: nada que revisar.",
  },
  "admin.ingest.candidate": {
    fr: "Candidat importé",
    en: "Imported candidate",
    es: "Candidato importado",
  },
  "admin.ingest.noCategory": {
    fr: "sans catégorie",
    en: "no category",
    es: "sin categoría",
  },
  "admin.ingest.categories": {
    fr: "Catégories proposées",
    en: "Suggested categories",
    es: "Categorías propuestas",
  },
  "admin.ingest.themes": {
    fr: "Thèmes extraits",
    en: "Extracted themes",
    es: "Temas extraídos",
  },
  "admin.ingest.showRaw": {
    fr: "Voir le contenu source brut",
    en: "Show the raw source content",
    es: "Ver el contenido original",
  },
  "admin.ingest.hideRaw": {
    fr: "Voir moins",
    en: "Show less",
    es: "Ver menos",
  },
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

  // --- Recommendations (ADR-069) ---
  "admin.reco.title": {
    fr: "Recommandations",
    en: "Recommendations",
    es: "Recomendaciones",
  },
  "admin.reco.compute": {
    fr: "Calculer les recommandations",
    en: "Compute recommendations",
    es: "Calcular recomendaciones",
  },
  "admin.reco.computing": {
    fr: "Calcul en cours…",
    en: "Computing…",
    es: "Calculando…",
  },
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
  "admin.reco.send": {
    fr: "Envoyer la sélection ({count})",
    en: "Send selection ({count})",
    es: "Enviar la selección ({count})",
  },
  "admin.reco.sending": { fr: "Envoi…", en: "Sending…", es: "Enviando…" },
  "admin.reco.detail": {
    fr: "Les événements les plus proches des centres d'intérêt de chaque membre, classés par affinité. Cochez les couples membre × événement à envoyer par email ; ceux déjà envoyés récemment sont ignorés.",
    en: "The events closest to each member's interests, ranked by affinity. Tick the member × event pairs to email; anything sent recently is skipped.",
    es: "Los eventos más afines a los intereses de cada miembro, ordenados por afinidad. Marca los pares miembro × evento que quieras enviar; los enviados recientemente se omiten.",
  },
  "admin.reco.emptyTitle": {
    fr: "Aucune recommandation",
    en: "No recommendations",
    es: "Sin recomendaciones",
  },
  "admin.reco.readyTitle": {
    fr: "Prêt à calculer",
    en: "Ready to compute",
    es: "Listo para calcular",
  },
  "admin.reco.select": {
    fr: "Sélectionner {title}",
    en: "Select {title}",
    es: "Seleccionar {title}",
  },
  "admin.reco.alreadySent": {
    fr: "déjà envoyé",
    en: "already sent",
    es: "ya enviado",
  },
  "admin.reco.dateTbd": {
    fr: "date à venir",
    en: "date to come",
    es: "fecha por confirmar",
  },
  "admin.reco.affinity": {
    fr: "Score d'affinité",
    en: "Affinity score",
    es: "Puntuación de afinidad",
  },
  "admin.reco.sentToast": {
    fr: "{count} recommandation envoyée.|{count} recommandations envoyées.",
    en: "{count} recommendation sent.|{count} recommendations sent.",
    es: "{count} recomendación enviada.|{count} recomendaciones enviadas.",
  },
  "admin.reco.skipped": {
    fr: " ({count} ignorée — déjà envoyée)| ({count} ignorées — déjà envoyées)",
    en: " ({count} skipped — already sent)| ({count} skipped — already sent)",
    es: " ({count} omitida: ya enviada)| ({count} omitidas: ya enviadas)",
  },

  // --- Matching funnel (ADR-070) ---
  "admin.matching.title": {
    fr: "Rencontres",
    en: "Matching",
    es: "Encuentros",
  },
  "admin.matching.sendPrompts": {
    fr: "Lancer les emails",
    en: "Send the emails",
    es: "Enviar los correos",
  },
  "admin.matching.notPrompted": {
    fr: "Non envoyés",
    en: "Not sent",
    es: "Sin enviar",
  },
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
  "admin.matching.funnelDetail": {
    fr: "Le parcours par date : présent·es → visibles pour les rencontres → intentions → rencontres réciproques. La colonne « Emails rencontres » dit si les invitations sont parties ; le bouton les lance à la main pour une date passée, sans risque de doublon.",
    en: "The funnel per date: attended → visible for connections → intents → mutual matches. The “Connection emails” column says whether the invitations went out; the button sends them by hand for a past date, with no risk of duplicates.",
    es: "El embudo por fecha: asistieron → visibles para encuentros → intenciones → encuentros recíprocos. La columna «Correos de encuentros» indica si se enviaron las invitaciones; el botón las lanza a mano para una fecha pasada, sin riesgo de duplicados.",
  },
  "admin.matching.matchesDetail": {
    fr: "Le détail de chaque rencontre réciproque (qui ↔ qui), tous événements confondus, partenaires inclus.",
    en: "Every mutual match (who ↔ who), across all events, partners included.",
    es: "Cada encuentro recíproco (quién ↔ quién), en todos los eventos, socios incluidos.",
  },
  "admin.matching.tab.byEvent": {
    fr: "Par événement",
    en: "By event",
    es: "Por evento",
  },
  "admin.matching.tab.matches": {
    fr: "Rencontres membres",
    en: "Member matches",
    es: "Encuentros de miembros",
  },
  "admin.matching.col.event": { fr: "Événement", en: "Event", es: "Evento" },
  "admin.matching.col.participants": {
    fr: "Participants",
    en: "Attendees",
    es: "Asistentes",
  },
  "admin.matching.col.matchable": {
    fr: "Matchables",
    en: "Matchable",
    es: "Emparejables",
  },
  "admin.matching.col.intents": {
    fr: "Intentions",
    en: "Intents",
    es: "Intenciones",
  },
  "admin.matching.col.matches": {
    fr: "Rencontres",
    en: "Matches",
    es: "Encuentros",
  },
  "admin.matching.col.conversion": {
    fr: "Conversion",
    en: "Conversion",
    es: "Conversión",
  },
  "admin.matching.col.emails": {
    fr: "Emails rencontres",
    en: "Connection emails",
    es: "Correos de encuentros",
  },
  "admin.matching.col.memberA": {
    fr: "Membre A",
    en: "Member A",
    es: "Miembro A",
  },
  "admin.matching.col.memberB": {
    fr: "Membre B",
    en: "Member B",
    es: "Miembro B",
  },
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
