import { RoleGate } from "@/components/role-gate";

// Partner surface, lazy-loaded per audience (ADR-037).
export default function PartnerSurface() {
  return (
    <RoleGate allow={["partner_admin", "admin", "super_admin"]}>
      <main className="mx-auto max-w-2xl p-6">
        <h1 className="text-2xl font-semibold">Espace partenaire</h1>
        <p className="text-muted-foreground">Événements, offres — à venir.</p>
      </main>
    </RoleGate>
  );
}
