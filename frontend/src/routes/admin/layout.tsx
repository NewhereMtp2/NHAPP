import { ADMIN_NAV } from "@/components/shell/nav-config";
import { AppShell } from "@/components/shell/app-shell";
import { RoleGate } from "@/components/role-gate";

// Backoffice surface shell (ADR-062). The former 6-tab monolith is now a layout route + thin
// child routes; the sidebar nav comes from ADMIN_NAV. Security is server-side (ADR-014); this
// gate is UX only.
export default function AdminLayout() {
  return (
    <RoleGate allow={["admin", "super_admin"]}>
      <AppShell surface="admin" title="NewHere — Admin" nav={ADMIN_NAV} />
    </RoleGate>
  );
}
