import { useState } from "react";

import { errorMessage } from "@/lib/errors";
import { useAdminUsers } from "@/lib/queries";

export function AdminMembers() {
  const [q, setQ] = useState("");
  const { data, error, isLoading } = useAdminUsers(q);

  return (
    <div className="space-y-3">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Rechercher par email…"
        className="w-full max-w-sm rounded-md border p-2 text-sm"
      />
      {error && <p className="text-sm text-destructive">{errorMessage(error)}</p>}
      {isLoading && <p className="text-sm text-muted-foreground">Chargement…</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-muted-foreground">
            <tr>
              <th className="p-2">Email</th>
              <th className="p-2">Ville</th>
              <th className="p-2">Abonnement</th>
              <th className="p-2">Inscriptions</th>
              <th className="p-2">Rôles</th>
            </tr>
          </thead>
          <tbody>
            {(data ?? []).map((u) => (
              <tr key={u.id} className="border-t">
                <td className="p-2 font-medium">{u.email}</td>
                <td className="p-2">{u.city_name ?? "—"}</td>
                <td className="p-2">
                  {u.plan ? `${u.plan} · ${u.subscription_status}` : "—"}
                </td>
                <td className="p-2">{u.registrations_count}</td>
                <td className="p-2 text-muted-foreground">
                  {u.roles.join(", ")}
                </td>
              </tr>
            ))}
            {(data ?? []).length === 0 && !isLoading && (
              <tr>
                <td colSpan={5} className="p-2 text-muted-foreground">
                  Aucun membre.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
