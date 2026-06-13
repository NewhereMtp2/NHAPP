import { useMemo, useState } from "react";
import { Link } from "react-router";

import { EventCard } from "@/components/events/event-card";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { ContactLinks } from "@/components/matching/contact-links";
import { useTranslation } from "@/i18n";
import { EventRating } from "@/components/matching/event-rating";
import { MatchPanel } from "@/components/matching/match-panel";
import { OfferCard } from "@/components/offers/offer-card";
import { RoleGate } from "@/components/role-gate";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { PLAN_LABELS, RELATIONSHIP_LABELS } from "@/lib/constants";
import { errorMessage } from "@/lib/errors";
import {
  type EventSummary,
  useCancelRegistration,
  useDeleteAccount,
  useEvents,
  useExportAccount,
  useBuyTicket,
  useCancelSubscription,
  useMatches,
  useMe,
  useMyRegistrations,
  useOffers,
  useRecommendations,
  useProfile,
  useRedeemOffer,
  useRegisterToEvent,
  useSetMatchable,
  useSubscribe,
  useSubscription,
  useUpdateProfile,
} from "@/lib/queries";
import { useAuth } from "@/providers/auth";

export default function AppSurface() {
  return (
    <RoleGate allow={["user", "admin", "super_admin"]}>
      <Dashboard />
    </RoleGate>
  );
}

function Dashboard() {
  const { hasRole, signOut } = useAuth();
  const { t } = useTranslation();
  const [msg, setMsg] = useState<string | null>(null);

  const me = useMe();
  const profile = useProfile();
  const events = useEvents();
  const offers = useOffers();
  const registrations = useMyRegistrations();
  const matches = useMatches();
  const recos = useRecommendations();
  const subscription = useSubscription();

  // Subscription gate: /events returns 402 until the user is subscribed (ADR-016).
  const gated =
    events.error instanceof ApiError && events.error.problem.status === 402;

  const subscribe = useSubscribe();
  const cancelSubscription = useCancelSubscription();
  const updateProfile = useUpdateProfile();
  const register = useRegisterToEvent();
  const buyTicket = useBuyTicket();
  const setMatchable = useSetMatchable();
  const redeem = useRedeemOffer();
  const cancelReg = useCancelRegistration();
  const exportAccount = useExportAccount();
  const deleteAccount = useDeleteAccount();
  const busy =
    subscribe.isPending ||
    cancelSubscription.isPending ||
    updateProfile.isPending ||
    register.isPending ||
    buyTicket.isPending ||
    setMatchable.isPending ||
    redeem.isPending ||
    cancelReg.isPending ||
    exportAccount.isPending ||
    deleteAccount.isPending;

  const registeredEventIds = useMemo(
    () => new Set((registrations.data ?? []).map((r) => r.event_id)),
    [registrations.data],
  );
  const titleById = useMemo(
    () => Object.fromEntries((events.data ?? []).map((e) => [e.id, e.title])),
    [events.data],
  );

  const firstError =
    me.error ??
    (events.error && !gated ? events.error : null) ??
    subscribe.error ??
    updateProfile.error ??
    register.error ??
    buyTicket.error ??
    redeem.error ??
    cancelReg.error ??
    cancelSubscription.error ??
    exportAccount.error ??
    deleteAccount.error ??
    null;
  const error = firstError ? errorMessage(firstError) : null;

  function doSubscribe(plan: "monthly" | "semiannual") {
    setMsg(null);
    subscribe.mutate(plan, {
      onSuccess: () => setMsg("Abonnement activé (test)."),
    });
  }
  function doRegister(ev: EventSummary) {
    setMsg(null);
    register.mutate(ev.slug, {
      onSuccess: () => setMsg(`Inscription confirmée : ${ev.title}.`),
    });
  }
  function doBuyTicket(ev: EventSummary) {
    setMsg(null);
    buyTicket.mutate(ev.slug, {
      onSuccess: () => setMsg(`Billet acheté (test) : ${ev.title}.`),
    });
  }
  function doRedeem(id: string, title: string) {
    setMsg(null);
    redeem.mutate(id, {
      onSuccess: () => setMsg(`Offre utilisée : ${title}.`),
    });
  }
  function doCancel(occurrenceId: string, title: string) {
    setMsg(null);
    cancelReg.mutate(occurrenceId, {
      onSuccess: () => setMsg(`Inscription annulée : ${title}.`),
    });
  }
  function doExport() {
    setMsg(null);
    exportAccount.mutate(undefined, {
      onSuccess: (data) => {
        const blob = new Blob([JSON.stringify(data, null, 2)], {
          type: "application/json",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "newhere-mes-donnees.json";
        a.click();
        URL.revokeObjectURL(url);
        setMsg("Tes données ont été exportées (JSON téléchargé).");
      },
    });
  }
  function doCancelSubscription() {
    setMsg(null);
    if (
      !window.confirm(
        "Annuler ton abonnement ? Tu gardes l'accès jusqu'à la fin de la période déjà payée, puis il ne sera pas renouvelé.",
      )
    )
      return;
    cancelSubscription.mutate(undefined, {
      onSuccess: () =>
        setMsg("Abonnement annulé : accès maintenu jusqu'à la fin de la période en cours."),
    });
  }
  function doDeleteAccount() {
    setMsg(null);
    if (
      !window.confirm(
        "Supprimer définitivement ton compte ? Tes données personnelles seront anonymisées. Cette action est irréversible.",
      )
    )
      return;
    deleteAccount.mutate(undefined, { onSuccess: () => void signOut() });
  }

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-6">
      <header className="flex items-center justify-between border-b pb-3">
        <h1 className="text-xl font-bold">NewHere</h1>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-muted-foreground">{me.data?.email}</span>
          <LanguageSwitcher
            onChange={(locale) => updateProfile.mutate({ locale })}
          />
          {hasRole("partner_admin") || hasRole("partner_member") ? (
            <Link
              to="/partner"
              className="text-primary underline-offset-4 hover:underline"
            >
              {t("nav.partner")}
            </Link>
          ) : null}
          {hasRole("admin") || hasRole("super_admin") ? (
            <Link
              to="/admin"
              className="text-primary underline-offset-4 hover:underline"
            >
              {t("nav.admin")}
            </Link>
          ) : null}
          <Button size="sm" variant="ghost" onClick={() => void signOut()}>
            {t("nav.signout")}
          </Button>
        </div>
      </header>

      {msg && <p className="rounded-md bg-secondary p-2 text-sm">{msg}</p>}
      {error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {error}
        </p>
      )}

      {gated ? (
        <section className="space-y-3 rounded-md border p-4 text-center">
          <h2 className="font-semibold">Abonnement requis</h2>
          <p className="text-sm text-muted-foreground">
            L'app est réservée aux abonnés. Active un abonnement de test pour
            débloquer.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={() => doSubscribe("monthly")} disabled={busy}>
              Mensuel (test)
            </Button>
            <Button
              variant="outline"
              onClick={() => doSubscribe("semiannual")}
              disabled={busy}
            >
              6 mois (test)
            </Button>
          </div>
        </section>
      ) : (
        <>
          <section className="space-y-2">
            <h2 className="font-semibold">Recommandés pour vous</h2>
            {(recos.data ?? []).length === 0 && (
              <p className="text-sm text-muted-foreground">
                Aucune reco (définis ta ville/intérêts).
              </p>
            )}
            {(recos.data ?? []).map((r) => (
              <div key={r.event_id} className="rounded-md border p-2 text-sm">
                <div className="font-medium">
                  {titleById[r.event_id] ?? r.event_id}
                </div>
                <div className="text-muted-foreground">{r.reason}</div>
              </div>
            ))}
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold">Mes inscriptions</h2>
            {(registrations.data ?? []).length === 0 && (
              <p className="text-sm text-muted-foreground">
                Aucune inscription.
              </p>
            )}
            {(registrations.data ?? []).map((r) => (
              <div
                key={r.occurrence_id}
                className="space-y-2 rounded-md border p-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm">
                    <div className="flex items-center gap-1.5 font-medium">
                      {r.event_title}
                      {r.access === "paid" && (
                        <span className="rounded bg-secondary px-1.5 py-0.5 text-xs font-normal">
                          Payé
                        </span>
                      )}
                    </div>
                    <div className="text-muted-foreground">
                      {new Date(r.start_at).toLocaleString()}
                      {r.attendance_status === "attended" ? " · présent ✓" : ""}
                    </div>
                    <label className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={r.is_matchable}
                        disabled={busy}
                        onChange={(e) =>
                          setMatchable.mutate({
                            occurrenceId: r.occurrence_id,
                            optIn: e.target.checked,
                          })
                        }
                      />
                      Visible pour les rencontres
                    </label>
                  </div>
                  {/* Paid admissions are refunded via the organizer (occurrence cancel), not self-cancelled. */}
                  {r.access === "free" && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => doCancel(r.occurrence_id, r.event_title)}
                    >
                      Annuler
                    </Button>
                  )}
                </div>
                {r.attendance_status === "attended" && (
                  <>
                    <EventRating occurrenceId={r.occurrence_id} />
                    <MatchPanel occurrenceId={r.occurrence_id} />
                  </>
                )}
              </div>
            ))}
          </section>

          {(matches.data ?? []).length > 0 && (
            <section className="space-y-2">
              <h2 className="font-semibold">Mes connexions</h2>
              {(matches.data ?? []).map((m) => (
                <div key={m.match_id} className="space-y-1 rounded-md border p-2 text-sm">
                  <div className="font-medium">{m.display_name}</div>
                  <div className="text-muted-foreground">
                    {m.event_title} ·{" "}
                    {new Date(m.start_at).toLocaleDateString()} ·{" "}
                    {RELATIONSHIP_LABELS[m.my_type] ?? m.my_type}
                    {" / "}
                    {RELATIONSHIP_LABELS[m.their_type] ?? m.their_type}
                  </div>
                  <ContactLinks contact={m.contact} />
                </div>
              ))}
            </section>
          )}

          <section className="space-y-2">
            <h2 className="font-semibold">Événements</h2>
            {(events.data ?? []).map((e) => (
              <EventCard
                key={e.id}
                event={e}
                registered={registeredEventIds.has(e.id)}
                busy={busy}
                onRegister={doRegister}
                onBuy={doBuyTicket}
              />
            ))}
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold">Offres partenaires</h2>
            {(offers.data ?? []).length === 0 && (
              <p className="text-sm text-muted-foreground">
                Aucune offre pour le moment.
              </p>
            )}
            {(offers.data ?? []).map((o) => (
              <OfferCard key={o.id} offer={o} busy={busy} onRedeem={doRedeem} />
            ))}
          </section>

          {profile.data && (
            <section className="space-y-2">
              <h2 className="font-semibold">Mes coordonnées</h2>
              <p className="text-sm text-muted-foreground">
                Révélées à tes connexions (matchs) selon ta préférence. Laisse un
                champ vide pour ne pas le partager.
              </p>
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const d = new FormData(e.currentTarget);
                  setMsg(null);
                  updateProfile.mutate(
                    {
                      phone: String(d.get("phone") || ""),
                      whatsapp: String(d.get("whatsapp") || ""),
                      telegram: String(d.get("telegram") || ""),
                      instagram: String(d.get("instagram") || ""),
                      social_visibility: String(d.get("social_visibility")),
                    },
                    { onSuccess: () => setMsg("Coordonnées enregistrées.") },
                  );
                }}
              >
                <input
                  name="phone"
                  defaultValue={profile.data.phone ?? ""}
                  placeholder="Téléphone"
                  className="w-full rounded-md border p-2 text-sm"
                />
                <input
                  name="whatsapp"
                  defaultValue={profile.data.whatsapp ?? ""}
                  placeholder="WhatsApp"
                  className="w-full rounded-md border p-2 text-sm"
                />
                <input
                  name="telegram"
                  defaultValue={profile.data.telegram ?? ""}
                  placeholder="Telegram (@pseudo)"
                  className="w-full rounded-md border p-2 text-sm"
                />
                <input
                  name="instagram"
                  defaultValue={profile.data.instagram ?? ""}
                  placeholder="Instagram (@pseudo)"
                  className="w-full rounded-md border p-2 text-sm"
                />
                <label className="flex items-center gap-2 text-sm">
                  Visibilité
                  <select
                    name="social_visibility"
                    defaultValue={profile.data.social_visibility}
                    className="rounded-md border p-1 text-sm"
                  >
                    <option value="matches_only">Visible par mes matchs</option>
                    <option value="never">Jamais</option>
                  </select>
                </label>
                <Button type="submit" size="sm" disabled={busy}>
                  Enregistrer
                </Button>
              </form>
            </section>
          )}

          {subscription.data && subscription.data.status !== "none" && (
            <section className="space-y-2 border-t pt-4">
              <h2 className="font-semibold">Abonnement</h2>
              {subscription.data.cancel_at_period_end ? (
                <p className="text-sm text-muted-foreground">
                  Abonnement {PLAN_LABELS[subscription.data.plan ?? ""] ?? ""} annulé.
                  {subscription.data.current_period_end
                    ? ` Accès maintenu jusqu'au ${new Date(
                        subscription.data.current_period_end,
                      ).toLocaleDateString()}, sans renouvellement.`
                    : " Il ne sera pas renouvelé."}
                </p>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">
                    Abonnement {PLAN_LABELS[subscription.data.plan ?? ""] ?? ""} actif.
                    {subscription.data.current_period_end
                      ? ` Prochain renouvellement le ${new Date(
                          subscription.data.current_period_end,
                        ).toLocaleDateString()}.`
                      : ""}
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={doCancelSubscription}
                    disabled={busy}
                  >
                    Annuler l'abonnement
                  </Button>
                </>
              )}
            </section>
          )}
        </>
      )}

      <section className="space-y-2 border-t pt-4">
        <h2 className="font-semibold">Données &amp; confidentialité</h2>
        <p className="text-sm text-muted-foreground">
          Exporte une copie de tes données, ou supprime ton compte (anonymisation
          immédiate, irréversible).
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={doExport} disabled={busy}>
            Exporter mes données
          </Button>
          <Button
            variant="destructive"
            onClick={doDeleteAccount}
            disabled={busy}
          >
            Supprimer mon compte
          </Button>
        </div>
      </section>
    </main>
  );
}
