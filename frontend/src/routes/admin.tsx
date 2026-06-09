import { RoleGate } from "@/components/role-gate";

// Admin surface, lazy-loaded per audience (ADR-037).
export default function AdminSurface() {
  return (
    <RoleGate allow={["admin", "super_admin"]}>
      <main className="mx-auto max-w-2xl p-6">
        <h1 className="text-2xl font-semibold">Administration</h1>
        <p className="text-muted-foreground">Modération, sources, broadcasts — à venir.</p>
      </main>
    </RoleGate>
  );
}
