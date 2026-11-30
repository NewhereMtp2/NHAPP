import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useTranslation } from "@/i18n";
import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";
import { errorMessage } from "@/lib/errors";
import { qk } from "@/lib/queries";

// « Je ne trouve pas mon billet » (ADR-092): attach guest purchases made with another email.
// The server mails a 6-digit code to that address; 5 attempts, resend after 30 seconds.
export function PurchaseLinkDialog() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function request(address: string) {
    setPending(true);
    try {
      await apiFetch("/account/purchase-link/request", {
        method: "POST",
        body: JSON.stringify({ email: address }),
      });
      setEmail(address);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  async function confirm(code: string) {
    if (!email) return;
    setPending(true);
    try {
      const res = await apiFetch<Schemas["PurchaseLinkResult"]>(
        "/account/purchase-link/confirm",
        { method: "POST", body: JSON.stringify({ email, code }) },
      );
      if (res.linked > 0) {
        toast.success(t("purchaseLink.done", { n: res.linked }));
        void qc.invalidateQueries({ queryKey: qk.registrations });
        setOpen(false);
        setEmail(null);
      } else {
        toast(t("purchaseLink.none"));
      }
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setEmail(null);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="link" size="sm" className="px-0">
          {t("purchaseLink.open")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("purchaseLink.open")}</DialogTitle>
          <DialogDescription>
            {email
              ? t("auth.email.sentTo", { email })
              : t("purchaseLink.intro")}
          </DialogDescription>
        </DialogHeader>
        {!email ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const v = String(
                new FormData(e.currentTarget).get("email") ?? "",
              ).trim();
              if (v) void request(v);
            }}
          >
            <Input
              name="email"
              type="email"
              required
              placeholder={t("purchaseLink.email")}
              aria-label={t("purchaseLink.email")}
            />
            <Button type="submit" className="w-full" disabled={pending}>
              {t("purchaseLink.send")}
            </Button>
          </form>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const v = String(
                new FormData(e.currentTarget).get("code") ?? "",
              ).trim();
              if (v) void confirm(v);
            }}
          >
            <Input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              placeholder={t("auth.email.code")}
              aria-label={t("auth.email.code")}
            />
            <Button type="submit" className="w-full" disabled={pending}>
              {t("purchaseLink.confirm")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() => void request(email)}
            >
              {t("auth.email.resend")}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
