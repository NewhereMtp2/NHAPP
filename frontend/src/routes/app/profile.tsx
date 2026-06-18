import { useState } from "react";

import { DataPrivacySection } from "@/components/account/data-privacy";
import { Button } from "@/components/ui/button";
import { PLAN_LABELS } from "@/lib/constants";
import { errorMessage } from "@/lib/errors";
import {
  useCancelSubscription,
  useProfile,
  useSubscription,
  useUpdateProfile,
} from "@/lib/queries";

// Account screen: contact details (revealed to matches), subscription management, GDPR actions.
export default function ProfileRoute() {
  const profile = useProfile();
  const subscription = useSubscription();
  const updateProfile = useUpdateProfile();
  const cancelSubscription = useCancelSubscription();
  const [msg, setMsg] = useState<string | null>(null);
  const busy = updateProfile.isPending || cancelSubscription.isPending;
  const error = updateProfile.error ?? cancelSubscription.error ?? null;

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
        setMsg(
          "Abonnement annulé : accès maintenu jusqu'à la fin de la période en cours.",
        ),
    });
  }

  return (
    <div className="space-y-6">
      {msg && <p className="rounded-md bg-secondary p-2 text-sm">{msg}</p>}
      {error && (
        <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {errorMessage(error)}
        </p>
      )}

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
              Abonnement {PLAN_LABELS[subscription.data.plan ?? ""] ?? ""}{" "}
              annulé.
              {subscription.data.current_period_end
                ? ` Accès maintenu jusqu'au ${new Date(
                    subscription.data.current_period_end,
                  ).toLocaleDateString()}, sans renouvellement.`
                : " Il ne sera pas renouvelé."}
            </p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                Abonnement {PLAN_LABELS[subscription.data.plan ?? ""] ?? ""}{" "}
                actif.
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

      <DataPrivacySection />
    </div>
  );
}
