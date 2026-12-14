import { FileText, Loader2, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select-field";
import { type TranslationKey, useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  useAddPartnerDocument,
  useDeletePartnerDocument,
  usePartnerDocuments,
} from "@/lib/queries";

const KINDS = ["cgv", "image_rights", "other"] as const;

// A partner's PDFs (ADR-103): their defaults (profile) or one event's own documents, which then
// replace the default of the same kind on that event.
export function PartnerDocuments({
  partnerId,
  eventId,
}: {
  partnerId: string;
  eventId?: string;
}) {
  const { t } = useTranslation();
  const docs = usePartnerDocuments(partnerId, { eventId });
  const add = useAddPartnerDocument();
  const remove = useDeletePartnerDocument();
  const [formKey, setFormKey] = useState(0);
  const prefix = eventId ? `ev-${eventId}` : "pp";

  return (
    <section className="space-y-3 rounded-lg border p-4">
      <div>
        <h3 className="font-semibold">{t("docs.title")}</h3>
        <p className="text-sm text-muted-foreground">
          {t(eventId ? "docs.eventLead" : "docs.lead")}
        </p>
      </div>
      {(docs.data ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("docs.empty")}</p>
      ) : (
        <ul className="divide-y">
          {(docs.data ?? []).map((d) => (
            <li
              key={d.id}
              className="flex items-center justify-between gap-2 py-2"
            >
              <a
                href={d.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 text-sm text-primary underline-offset-4 hover:underline"
              >
                <FileText className="size-4" />
                {d.title}
                <span className="text-xs text-muted-foreground">
                  · {t(`docs.kind.${d.kind}` as TranslationKey)}
                </span>
              </a>
              <Button
                size="icon"
                variant="ghost"
                aria-label={t("wizard.remove")}
                disabled={remove.isPending}
                onClick={() =>
                  remove.mutate(d.id, {
                    onError: (err) => toast.error(errorMessage(err)),
                  })
                }
              >
                <Trash2 className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form
        key={formKey}
        className="grid items-end gap-3 sm:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1fr)_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          const d = new FormData(e.currentTarget);
          const file = d.get("file");
          if (!(file instanceof File) || file.size === 0) return;
          if (file.type !== "application/pdf") {
            toast.error(t("docs.pdfOnly"));
            return;
          }
          const kind = String(d.get("kind") || "cgv");
          add.mutate(
            {
              partnerId,
              eventId,
              kind,
              title:
                String(d.get("title") || "").trim() ||
                t(`docs.kind.${kind}` as TranslationKey),
              file,
            },
            {
              onSuccess: () => setFormKey((k) => k + 1),
              onError: (err) => toast.error(errorMessage(err)),
            },
          );
        }}
      >
        <div className="space-y-1.5">
          <Label>{t("docs.kind")}</Label>
          <SelectField
            name="kind"
            className="w-full"
            ariaLabel={t("docs.kind")}
            defaultValue="cgv"
            options={KINDS.map((k) => ({
              value: k,
              label: t(`docs.kind.${k}` as TranslationKey),
            }))}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${prefix}-doc-title`}>{t("docs.docTitle")}</Label>
          <Input id={`${prefix}-doc-title`} name="title" maxLength={120} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${prefix}-doc-file`}>{t("docs.file")}</Label>
          <Input
            id={`${prefix}-doc-file`}
            name="file"
            type="file"
            accept="application/pdf"
          />
        </div>
        <Button type="submit" disabled={add.isPending}>
          {add.isPending && <Loader2 className="size-4 animate-spin" />}
          {t("docs.add")}
        </Button>
      </form>
    </section>
  );
}

/** The documents shown to members on an event / offer. */
export function DocumentLinks({
  documents,
}: {
  documents: { kind: string; title: string; url: string }[] | undefined;
}) {
  const { t } = useTranslation();
  if (!documents || documents.length === 0) return null;
  return (
    <div className="space-y-1">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t("docs.shownTitle")}
      </p>
      <ul className="space-y-1">
        {documents.map((d) => (
          <li key={d.url}>
            <a
              href={d.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-sm text-primary underline-offset-4 hover:underline"
            >
              <FileText className="size-4" />
              {d.title}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
