import { RoleGate } from "@/components/role-gate";

// User surface (subscriber app). Lazy-loaded as its own bundle (ADR-037).
export default function AppSurface() {
  return (
    <RoleGate allow={["user", "admin", "super_admin"]}>
      <main className="mx-auto max-w-2xl p-6">
        <h1 className="text-2xl font-semibold">Mon espace</h1>
        <p className="text-muted-foreground">Découverte, inscriptions, reco — à venir.</p>
      </main>
    </RoleGate>
  );
}
