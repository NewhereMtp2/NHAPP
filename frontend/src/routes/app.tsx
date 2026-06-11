import { useMemo, useState } from "react";
import { Link } from "react-router";

import { PublisherBadge } from "@/components/publisher-badge";
import { RoleGate } from "@/components/role-gate";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import {
  type EventSummary,
  useCancelRegistration,
  useEvents,
  useMatches,
  useMatchIntent,
  useMe,
  useMyRegistrations,
  useOffers,
  useParticipants,
  useRecommendations,
  useRedeemOffer,
  useRegisterToEvent,
  useSubscribe,
  useUpdateProfile,
} from "@/lib/queries";
import {
  OFFER_TYPE_LABELS,
  RELATIONSHIP_LABELS,
  RELATIONSHIP_TYPES,
} from "@/lib/constants";

function MatchPanel({ occurrenceId }: { occurrenceId: string }) {
  const [open, setOpen] = useState(false);
  const participants = useParticipants(occurrenceId, open);
  const intent = useMatchIntent(occurrenceId);
  // Per-participant outcome: "sent" (intent recorded) or "matched" (reciprocal).
  const [outcome, setOutcome] = useState<Record<string, "sent" | "matched">>(
    {},
  );

  function express(participantId: string, relationshipType: string) {
    intent.mutate(
      { to_participant_id: participantId, relationship_type: relationshipType },
      {
        onSuccess: (res) =>
          setOutcome((prev) => ({
            ...prev,
            [participantId]: res.matched ? "matched" : "sent",
          })),
      },
    );
  }

  if (!open) {
    return (
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Rencontres
      </Button>
    );
  }

  const gated =
    participants.error instanceof ApiError &&
    participants.error.problem.status === 403;

  return (
    <div className="space-y-2 rounded-md bg-secondary/40 p-2">
      {gated ? (
        <p className="text-xs text-muted-foreground">
          Active le matching à l'inscription pour voir les autres participants.
        </p>
      ) : (participants.data ?? []).length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Aucun autre participant pour le moment.
        </p>
      ) : (
        (participants.data ?? []).map((p) => (
          <div
            key={p.participant_id}
            className="flex items-center justify-between gap-2 text-sm"
          >
            <span className="font-medium">{p.display_name}</span>
            {outcome[p.participant_id] === "matched" ? (
              <span className="text-xs font-medium text-primary">
                Connecté ✓
              </span>
            ) : outcome[p.participant_id] === "sent" ? (
              <span className="text-xs text-muted-foreground">
                Demande envoyée
              </span>
            ) : (
              <div className="flex gap-1">
                {RELATIONSHIP_TYPES.map((t) => (
                  <Button
                    key={t.value}
                    size="sm"
                    variant="outline"
                    disabled={intent.isPending}
                    onClick={() => express(p.participant_id, t.value)}
                  >
                    {t.label}
                  </Button>
                ))}
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}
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
  const [msg, setMsg] = useState<string | null>(null);

  const me = useMe();
  const events = useEvents();
  const offers = useOffers();
  const registrations = useMyRegistrations();
  const matches = useMatches();
  const recos = useRecommendations();

  // Subscription gate: /events returns 402 until the user is subscribed (ADR-016).
  const gated =
    events.error instanceof ApiError && events.error.problem.status === 402;

  const subscribe = useSubscribe();
  const updateProfile = useUpdateProfile();
  const register = useRegisterToEvent();
  const redeem = useRedeemOffer();
  const cancelReg = useCancelRegistration();
  const busy =
    subscribe.isPending ||
    updateProfile.isPending ||
    register.isPending ||
    redeem.isPending ||
    cancelReg.isPending;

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
    redeem.error ??
    cancelReg.error ??
    null;
  const error = firstError ? errorMessage(firstError) : null;

  function doSubscribe() {
    setMsg(null);
    subscribe.mutate("monthly", {
      onSuccess: () => setMsg("Abonnement activé (test)."),
    });
  }
  function doSetCity() {
    setMsg(null);
    updateProfile.mutate(
      {
        city_slug: "montpellier",
        preferred_category_slugs: ["concert", "outdoor", "sport"],
      },
      {
        onSuccess: () =>
          setMsg("Ville et centres d'intérêt définis (Montpellier)."),
      },
    );
  }
  function doRegister(ev: EventSummary) {
    setMsg(null);
    register.mutate(ev.slug, {
      onSuccess: () => setMsg(`Inscription confirmée : ${ev.title}.`),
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

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-6">
      <header className="flex items-center justify-between border-b pb-3">
        <h1 className="text-xl font-bold">NewHere</h1>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-muted-foreground">{me.data?.email}</span>
          {hasRole("partner_admin") || hasRole("partner_member") ? (
            <Link
              to="/partner"
              className="text-primary underline-offset-4 hover:underline"
            >
              Partenaire
            </Link>
          ) : null}
          {hasRole("admin") || hasRole("super_admin") ? (
            <Link
              to="/admin"
              className="text-primary underline-offset-4 hover:underline"
            >
              Admin
            </Link>
          ) : null}
          <Button size="sm" variant="ghost" onClick={() => void signOut()}>
            Se déconnecter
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
          <Button onClick={doSubscribe} disabled={busy}>
            S'abonner (test)
          </Button>
        </section>
      ) : (
        <>
          {me.data && !me.data.city_id && (
            <Button variant="outline" onClick={doSetCity} disabled={busy}>
              Définir ma ville (Montpellier)
            </Button>
          )}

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
                    <div className="font-medium">{r.event_title}</div>
                    <div className="text-muted-foreground">
                      {new Date(r.start_at).toLocaleString()}
                      {r.attendance_status === "attended" ? " · présent ✓" : ""}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => doCancel(r.occurrence_id, r.event_title)}
                  >
                    Annuler
                  </Button>
                </div>
                {r.attendance_status === "attended" && (
                  <MatchPanel occurrenceId={r.occurrence_id} />
                )}
              </div>
            ))}
          </section>

          {(matches.data ?? []).length > 0 && (
            <section className="space-y-2">
              <h2 className="font-semibold">Mes connexions</h2>
              {(matches.data ?? []).map((m) => (
                <div key={m.match_id} className="rounded-md border p-2 text-sm">
                  <div className="font-medium">{m.display_name}</div>
                  <div className="text-muted-foreground">
                    {m.event_title} ·{" "}
                    {new Date(m.start_at).toLocaleDateString()} ·{" "}
                    {RELATIONSHIP_LABELS[m.my_type] ?? m.my_type}
                    {" / "}
                    {RELATIONSHIP_LABELS[m.their_type] ?? m.their_type}
                  </div>
                </div>
              ))}
            </section>
          )}

          <section className="space-y-2">
            <h2 className="font-semibold">Événements</h2>
            {(events.data ?? []).map((e) => (
              <div
                key={e.id}
                className="flex items-center justify-between gap-2 rounded-md border p-2"
              >
                <div className="text-sm">
                  <div className="font-medium">{e.title}</div>
                  <div className="text-muted-foreground">
                    {e.is_free
                      ? "Gratuit"
                      : `${((e.price_cents ?? 0) / 100).toFixed(2)} €`}
                    {e.next_occurrence_start
                      ? ` · ${new Date(e.next_occurrence_start).toLocaleString()}`
                      : ""}
                  </div>
                  <PublisherBadge publisher={e.publisher} />
                </div>
                {registeredEventIds.has(e.id) ? (
                  <Button size="sm" variant="secondary" disabled>
                    Inscrit ✓
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => doRegister(e)}
                  >
                    S'inscrire
                  </Button>
                )}
              </div>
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
              <div
                key={o.id}
                className="flex items-center justify-between gap-2 rounded-md border p-2"
              >
                <div className="text-sm">
                  <div className="font-medium">{o.title}</div>
                  <div className="text-muted-foreground">
                    {OFFER_TYPE_LABELS[o.offer_type] ?? o.offer_type}
                    {o.ends_at
                      ? ` · jusqu'au ${new Date(o.ends_at).toLocaleDateString()}`
                      : ""}
                  </div>
                  <PublisherBadge publisher={o.publisher} />
                </div>
                {o.redeemed_by_me ? (
                  <Button size="sm" variant="secondary" disabled>
                    Utilisée ✓
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => doRedeem(o.id, o.title)}
                  >
                    Marquer utilisée
                  </Button>
                )}
              </div>
            ))}
          </section>
        </>
      )}
    </main>
  );
}
