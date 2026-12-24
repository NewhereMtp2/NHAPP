import { Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select-field";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  fetchPartnerCodePreview,
  type PartnerAdminCreated,
  useOnboardPartner,
} from "@/lib/queries";

export async function copyText(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error(text);
  }
}

// « Inviter un partenaire » (ADR-111): name, type, optional email. The code is shown before
// sending; without an email the admin gets a link to copy.
export function InvitePartnerDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const onboard = useOnboardPartner();
  const [name, setName] = useState("");
  const [code, setCode] = useState<string | null>(null);
  const [result, setResult] = useState<PartnerAdminCreated | null>(null);

  useEffect(() => {
    if (!name.trim()) {
      setCode(null);
      return;
    }
    const timer = setTimeout(() => {
      fetchPartnerCodePreview(name)
        .then((r) => setCode(r.code))
        .catch(() => setCode(null));
    }, 300);
    return () => clearTimeout(timer);
  }, [name]);

  function close(next: boolean) {
    if (!next) {
      setName("");
      setCode(null);
      setResult(null);
      onboard.reset();
    }
    onOpenChange(next);
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">
            {t("admin.partners.invite.title")}
          </DialogTitle>
          <DialogDescription>
            {t("admin.partners.invite.detail")}
          </DialogDescription>
        </DialogHeader>

        {result ? (
          <div className="space-y-3 text-sm" data-testid="invite-result">
            <p>
              {result.emailed
                ? t("admin.partners.invite.sent", { name: result.partner.name })
                : t("admin.partners.invite.linkOnly", {
                    name: result.partner.name,
                  })}
            </p>
            <p>
              {t("admin.partners.code")} :{" "}
              <span className="font-mono font-semibold">
                {result.partner.code}
              </span>
            </p>
            {result.invitation_url && (
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={result.invitation_url}
                  aria-label={t("admin.partners.inviteLink")}
                />
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  aria-label={t("admin.partners.copyLink")}
                  onClick={() =>
                    void copyText(
                      result.invitation_url ?? "",
                      t("admin.partners.linkCopied"),
                    )
                  }
                >
                  <Copy className="size-4" />
                </Button>
              </div>
            )}
            <DialogFooter>
              <Button onClick={() => close(false)}>{t("action.close")}</Button>
            </DialogFooter>
          </div>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              onboard.mutate(
                {
                  name: String(fd.get("name") ?? "").trim(),
                  type: String(fd.get("type") || "partenaire"),
                  email: String(fd.get("email") ?? "").trim() || null,
                },
                {
                  onSuccess: setResult,
                  onError: (err) => toast.error(errorMessage(err)),
                },
              );
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="invite-name">
                {t("admin.partners.namePlaceholder")}
              </Label>
              <Input
                id="invite-name"
                name="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              {code && (
                <p
                  className="text-xs text-muted-foreground"
                  data-testid="code-preview"
                >
                  {t("admin.partners.invite.codePreview")}{" "}
                  <span className="font-mono font-semibold text-foreground">
                    {code}
                  </span>
                </p>
              )}
            </div>
            <div className="space-y-1">
              <Label>{t("admin.partners.type")}</Label>
              <SelectField
                name="type"
                defaultValue="partenaire"
                ariaLabel={t("admin.partners.type")}
                options={[
                  {
                    value: "partenaire",
                    label: t("admin.partners.type.partenaire"),
                  },
                  {
                    value: "city_connector",
                    label: t("admin.partners.type.city_connector"),
                  },
                ]}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="invite-email">
                {t("admin.partners.invite.email")}
              </Label>
              <Input id="invite-email" name="email" type="email" />
              <p className="text-xs text-muted-foreground">
                {t("admin.partners.invite.emailHint")}
              </p>
            </div>
            <DialogFooter>
              <Button
                type="submit"
                disabled={onboard.isPending || !name.trim()}
              >
                {t("admin.partners.invite.submit")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
