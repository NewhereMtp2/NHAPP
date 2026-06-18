import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { errorMessage } from "@/lib/errors";
import { useDeleteAccount, useExportAccount } from "@/lib/queries";
import { useAuth } from "@/providers/auth";

// GDPR self-service (ADR-015): export a JSON copy, or delete the account (immediate
// anonymization). Kept accessible even while the subscription gate is up (account is a gate
// exception, ADR-016), so it lives in its own component reused by the gate view + profile.
export function DataPrivacySection() {
  const { signOut } = useAuth();
  const exportAccount = useExportAccount();
  const deleteAccount = useDeleteAccount();
  const busy = exportAccount.isPending || deleteAccount.isPending;

  function doExport() {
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
        toast.success("Tes données ont été exportées (JSON téléchargé).");
      },
      onError: (e) => toast.error(errorMessage(e)),
    });
  }

  function doDeleteAccount() {
    // TODO(ux): replace window.confirm with a shadcn Dialog during the screen-by-screen pass.
    if (
      !window.confirm(
        "Supprimer définitivement ton compte ? Tes données personnelles seront anonymisées. Cette action est irréversible.",
      )
    )
      return;
    deleteAccount.mutate(undefined, {
      onSuccess: () => void signOut(),
      onError: (e) => toast.error(errorMessage(e)),
    });
  }

  return (
    <Card className="space-y-2 p-4 shadow-sm">
      <h2 className="font-serif text-2xl">Données &amp; confidentialité</h2>
      <p className="text-sm text-muted-foreground">
        Exporte une copie de tes données, ou supprime ton compte (anonymisation
        immédiate, irréversible).
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={doExport} disabled={busy}>
          Exporter mes données
        </Button>
        <Button variant="destructive" onClick={doDeleteAccount} disabled={busy}>
          Supprimer mon compte
        </Button>
      </div>
    </Card>
  );
}
