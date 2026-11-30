import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import { useAdminAuditLogs } from "@/lib/queries";

export function AdminAuditLog() {
  const { t } = useTranslation();
  const { data, error, isLoading } = useAdminAuditLogs();

  if (error)
    return <p className="text-sm text-destructive">{errorMessage(error)}</p>;
  if (isLoading)
    return <p className="text-sm text-muted-foreground">Chargement…</p>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-muted-foreground">
          <tr>
            <th className="p-2">Date</th>
            <th className="p-2">Admin</th>
            <th className="p-2">Action</th>
            <th className="p-2">Cible</th>
            <th className="p-2">Détail</th>
          </tr>
        </thead>
        <tbody>
          {(data ?? []).map((a) => (
            <tr key={a.id} className="border-t">
              <td className="p-2 whitespace-nowrap text-muted-foreground">
                {new Date(a.created_at).toLocaleString("fr-FR")}
              </td>
              <td className="p-2">{a.admin_email ?? "—"}</td>
              <td className="p-2 font-medium">{a.action}</td>
              <td className="p-2 text-muted-foreground">{a.entity_type}</td>
              <td className="p-2">{a.summary}</td>
            </tr>
          ))}
          {(data ?? []).length === 0 && (
            <tr>
              <td colSpan={5} className="p-2 text-muted-foreground">
                {t("admin.audit.empty")}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
