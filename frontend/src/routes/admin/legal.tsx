import { ExternalLink, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select-field";
import { Textarea } from "@/components/ui/textarea";
import { type TranslationKey, useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  useAdminLegal,
  usePublishLegal,
  useUploadLegalPdf,
} from "@/lib/queries";
import { useFormat } from "@/lib/use-format";

const KINDS = ["cgu", "cgv", "privacy"] as const;

// Versioned CGU / CGV / privacy policy (ADR-103): publish a version, see every version with its
// acceptance count. A version can ask every member to accept it again.
export default function AdminLegalRoute() {
  const { t } = useTranslation();
  const f = useFormat();
  const versions = useAdminLegal();
  const publish = usePublishLegal();
  const upload = useUploadLegalPdf();
  const [formKey, setFormKey] = useState(0);
  const [url, setUrl] = useState("");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl">{t("legal.admin.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("legal.admin.lead")}</p>
      </div>

      <Card className="space-y-4 p-5">
        <h2 className="font-serif text-xl">{t("legal.admin.publish")}</h2>
        <form
          key={formKey}
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const d = new FormData(e.currentTarget);
            const kind = String(d.get("kind") || "cgu");
            publish.mutate(
              {
                kind,
                title:
                  String(d.get("title") || "").trim() ||
                  t(`legal.kind.${kind}` as TranslationKey),
                url: url.trim(),
                summary: String(d.get("summary") || "").trim() || null,
                requires_reacceptance: d.get("reaccept") === "on",
              },
              {
                onSuccess: (doc) => {
                  toast.success(
                    t("legal.admin.published", { version: doc.version }),
                  );
                  setUrl("");
                  setFormKey((k) => k + 1);
                },
                onError: (err) => toast.error(errorMessage(err)),
              },
            );
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{t("legal.admin.kind")}</Label>
              <SelectField
                name="kind"
                className="w-full"
                ariaLabel={t("legal.admin.kind")}
                defaultValue="cgu"
                options={KINDS.map((k) => ({
                  value: k,
                  label: t(`legal.kind.${k}` as TranslationKey),
                }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lg-title">{t("legal.admin.docTitle")}</Label>
              <Input id="lg-title" name="title" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="lg-url">{t("legal.admin.url")}</Label>
              <Input
                id="lg-url"
                type="url"
                value={url}
                placeholder="https://www.newhere.fr/cgu.html"
                onChange={(e) => setUrl(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lg-pdf">{t("legal.admin.pdf")}</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="lg-pdf"
                  type="file"
                  accept="application/pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    upload.mutate(file, {
                      onSuccess: setUrl,
                      onError: (err) => toast.error(errorMessage(err)),
                    });
                  }}
                />
                {upload.isPending && (
                  <Loader2 className="size-4 animate-spin" />
                )}
              </div>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lg-summary">{t("legal.admin.summary")}</Label>
            <Textarea id="lg-summary" name="summary" rows={2} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox name="reaccept" />
            {t("legal.admin.reaccept")}
          </label>
          <Button type="submit" disabled={!url.trim() || publish.isPending}>
            {t("legal.admin.publish")}
          </Button>
        </form>
      </Card>

      <ul className="space-y-2">
        {(versions.data ?? []).map((v) => (
          <li key={v.id}>
            <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="space-y-1">
                <p className="font-semibold">
                  {t(`legal.kind.${v.kind}` as TranslationKey)} · v{v.version}{" "}
                  {v.is_current && <Badge>{t("legal.admin.current")}</Badge>}{" "}
                  {v.requires_reacceptance && (
                    <Badge variant="outline">
                      {t("legal.admin.reacceptFlag")}
                    </Badge>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  {f.dateTime(v.published_at)} ·{" "}
                  {t("legal.admin.acceptances", { count: v.acceptances })}
                </p>
                {v.summary && <p className="text-sm">{v.summary}</p>}
              </div>
              <a
                href={v.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline"
              >
                {v.title}
                <ExternalLink className="size-3.5" />
              </a>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
