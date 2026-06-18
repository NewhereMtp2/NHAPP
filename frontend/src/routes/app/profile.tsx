import { toast } from "sonner";

import { DataPrivacySection } from "@/components/account/data-privacy";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
  const busy = updateProfile.isPending || cancelSubscription.isPending;

  function doCancelSubscription() {
    // TODO(ux): replace window.confirm with a shadcn Dialog during the screen-by-screen pass.
    if (
      !window.confirm(
        "Annuler ton abonnement ? Tu gardes l'accès jusqu'à la fin de la période déjà payée, puis il ne sera pas renouvelé.",
      )
    )
      return;
    cancelSubscription.mutate(undefined, {
      onSuccess: () =>
        toast.success(
          "Abonnement annulé : accès maintenu jusqu'à la fin de la période en cours.",
        ),
      onError: (e) => toast.error(errorMessage(e)),
    });
  }

  return (
    <div className="space-y-6">
      {profile.data && (
        <Card className="space-y-3 p-4 shadow-sm">
          <div>
            <h2 className="font-serif text-2xl">Mes coordonnées</h2>
            <p className="text-sm text-muted-foreground">
              Révélées à tes connexions (matchs) selon ta préférence. Laisse un
              champ vide pour ne pas le partager.
            </p>
          </div>
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              updateProfile.mutate(
                {
                  phone: String(d.get("phone") || ""),
                  whatsapp: String(d.get("whatsapp") || ""),
                  telegram: String(d.get("telegram") || ""),
                  instagram: String(d.get("instagram") || ""),
                  social_visibility: String(d.get("social_visibility")),
                },
                {
                  onSuccess: () => toast.success("Coordonnées enregistrées."),
                  onError: (err) => toast.error(errorMessage(err)),
                },
              );
            }}
          >
            <Input
              name="phone"
              defaultValue={profile.data.phone ?? ""}
              placeholder="Téléphone"
            />
            <Input
              name="whatsapp"
              defaultValue={profile.data.whatsapp ?? ""}
              placeholder="WhatsApp"
            />
            <Input
              name="telegram"
              defaultValue={profile.data.telegram ?? ""}
              placeholder="Telegram (@pseudo)"
            />
            <Input
              name="instagram"
              defaultValue={profile.data.instagram ?? ""}
              placeholder="Instagram (@pseudo)"
            />
            <label className="flex items-center gap-2 text-sm">
              Visibilité
              <select
                name="social_visibility"
                defaultValue={profile.data.social_visibility}
                className="rounded-md border bg-background p-1.5 text-sm"
              >
                <option value="matches_only">Visible par mes matchs</option>
                <option value="never">Jamais</option>
              </select>
            </label>
            <Button type="submit" size="sm" disabled={busy}>
              Enregistrer
            </Button>
          </form>
        </Card>
      )}

      {subscription.data && subscription.data.status !== "none" && (
        <Card className="space-y-2 p-4 shadow-sm">
          <h2 className="font-serif text-2xl">Abonnement</h2>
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
        </Card>
      )}

      <DataPrivacySection />
    </div>
  );
}
