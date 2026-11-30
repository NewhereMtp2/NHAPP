import { Check, Copy, Ticket } from "lucide-react";
import { useState } from "react";
import { useOutletContext } from "react-router";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  useCreatePartnerPromo,
  usePartnerEvents,
  usePartnerOffers,
  usePartnerPromos,
} from "@/lib/queries";
import { useFormat } from "@/lib/use-format";
import type { PartnerOutletContext } from "@/routes/partner/layout";

// Partner-owned coupons (ADR-025, partner.md): single-use % off the subscription, and %/fixed
// coupons scoped to a paid event with a redeem cap. All listed with a copyable code.
export default function PartnerCouponsRoute() {
  const { t } = useTranslation();
  const f = useFormat();
  const { partner } = useOutletContext<PartnerOutletContext>();
  const promos = usePartnerPromos();
  const create = useCreatePartnerPromo();
  const [copied, setCopied] = useState<string | null>(null);
  const list = promos.data ?? [];

  function copy(code: string) {
    void navigator.clipboard?.writeText(code);
    setCopied(code);
    setTimeout(() => setCopied((c) => (c === code ? null : c)), 1500);
  }

  return (
    <div className="space-y-6">
      <Card className="space-y-3 p-4 shadow-sm">
        <div>
          <h2 className="font-serif text-2xl">{t("partner.coupons.title")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("partner.coupons.detail")}
          </p>
        </div>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const d = new FormData(e.currentTarget);
            const code = String(d.get("code") || "")
              .trim()
              .toUpperCase();
            if (!code) return;
            create.mutate(
              {
                partner_id: partner.id,
                code,
                kind: "account_signup",
                discount_type: "percent",
                discount_value: Number(d.get("discount_value") || 20),
              },
              {
                onSuccess: () =>
                  toast.success(t("partner.coupons.createdToast", { code })),
                onError: (err) => toast.error(errorMessage(err)),
              },
            );
            e.currentTarget.reset();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="code">{t("partner.coupons.code")}</Label>
            <Input
              id="code"
              name="code"
              placeholder="ACME20"
              className="w-44 uppercase"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="discount_value">
              {t("partner.coupons.discount")}
            </Label>
            <Input
              id="discount_value"
              name="discount_value"
              type="number"
              min="0"
              max="100"
              defaultValue={20}
              className="w-28"
            />
          </div>
          <Button type="submit" disabled={create.isPending}>
            {t("partner.coupons.create")}
          </Button>
        </form>
      </Card>

      <EventCouponForm partnerId={partner.id} />

      <OfferCouponForm partnerId={partner.id} />

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">{t("partner.coupons.mine")}</h2>
        {list.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Ticket />
              </EmptyMedia>
              <EmptyTitle>{t("partner.coupons.empty")}</EmptyTitle>
              <EmptyDescription>
                {t("partner.coupons.emptyHint")}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          list.map((p) => (
            <Card
              key={p.id}
              className="flex items-center justify-between gap-3 p-3 shadow-sm"
            >
              <div className="flex items-center gap-3">
                <span className="rounded-md bg-secondary px-2.5 py-1 font-mono text-sm font-semibold tracking-wide">
                  {p.code}
                </span>
                <Badge className="border-transparent bg-brand/15 text-brand-ink">
                  {p.discount_type === "amount"
                    ? `−${f.price(p.discount_value)}`
                    : `−${p.discount_value}%`}
                </Badge>
                <Badge variant="outline" className="font-normal">
                  {p.kind === "event_payment"
                    ? t("partner.coupons.scope.event")
                    : p.kind === "offer_redemption"
                      ? t("partner.coupons.scope.offer")
                      : t("partner.coupons.scope.subscription")}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {p.max_uses != null
                    ? t("partner.coupons.usesCapped", {
                        used: p.used_count,
                        max: p.max_uses,
                      })
                    : t("partner.coupons.uses", { used: p.used_count })}
                  {p.status !== "active" ? ` · ${p.status}` : ""}
                </span>
              </div>
              <Button size="sm" variant="outline" onClick={() => copy(p.code)}>
                {copied === p.code ? (
                  <Check className="mr-1.5 size-4" />
                ) : (
                  <Copy className="mr-1.5 size-4" />
                )}
                {copied === p.code ? t("action.copied") : t("action.copy")}
              </Button>
            </Card>
          ))
        )}
      </section>
    </div>
  );
}

// Create a %/fixed coupon scoped to one of the partner's PAID events, with a redeem cap (partner.md).
function EventCouponForm({ partnerId }: { partnerId: string }) {
  const { t } = useTranslation();
  const events = usePartnerEvents(true);
  const create = useCreatePartnerPromo();
  const [eventId, setEventId] = useState("");
  const [type, setType] = useState("percent");
  const paid = (events.data ?? []).filter((e) => !e.is_free);

  return (
    <Card className="space-y-3 p-4 shadow-sm">
      <div>
        <h2 className="font-serif text-2xl">
          {t("partner.coupons.eventTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("partner.coupons.eventDetail")}
        </p>
      </div>
      {paid.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("partner.coupons.noPaidEvent")}
        </p>
      ) : (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const d = new FormData(e.currentTarget);
            const code = String(d.get("code") || "")
              .trim()
              .toUpperCase();
            const value = Number(d.get("discount_value") || 0);
            if (!code || !eventId || value <= 0) return;
            create.mutate(
              {
                partner_id: partnerId,
                code,
                kind: "event_payment",
                event_id: eventId,
                discount_type: type,
                discount_value:
                  type === "amount" ? Math.round(value * 100) : value,
                currency: type === "amount" ? "eur" : null,
                max_uses: d.get("max_uses") ? Number(d.get("max_uses")) : null,
              },
              {
                onSuccess: () =>
                  toast.success(t("partner.coupons.createdToast", { code })),
                onError: (err) => toast.error(errorMessage(err)),
              },
            );
            e.currentTarget.reset();
            setEventId("");
          }}
        >
          <div className="space-y-1.5">
            <Label>{t("admin.matching.col.event")}</Label>
            <Select value={eventId} onValueChange={setEventId}>
              <SelectTrigger
                className="w-48"
                aria-label={t("admin.matching.col.event")}
              >
                <SelectValue placeholder={t("partner.coupons.choose")} />
              </SelectTrigger>
              <SelectContent>
                {paid.map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ec-code">{t("partner.coupons.code")}</Label>
            <Input
              id="ec-code"
              name="code"
              placeholder="GIG10"
              className="w-36 uppercase"
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t("partner.coupons.type")}</Label>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger
                className="w-36"
                aria-label={t("partner.coupons.type")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="percent">
                  {t("partner.coupons.typePercent")}
                </SelectItem>
                <SelectItem value="amount">
                  {t("partner.coupons.typeAmount")}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ec-value">{t("partner.coupons.value")}</Label>
            <Input
              id="ec-value"
              name="discount_value"
              type="number"
              min="0"
              step="0.01"
              className="w-24"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ec-max">{t("partner.coupons.max")}</Label>
            <Input
              id="ec-max"
              name="max_uses"
              type="number"
              min="1"
              placeholder="∞"
              className="w-20"
            />
          </div>
          <Button type="submit" disabled={create.isPending}>
            {t("partner.coupons.create")}
          </Button>
        </form>
      )}
    </Card>
  );
}

// A coupon scoped to one of the partner's published services & produits (ADR-085). The benefit is
// granted in their own shop, so the code's job is to make it *limited* — hence the redeem cap.
function OfferCouponForm({ partnerId }: { partnerId: string }) {
  const { t } = useTranslation();
  const offers = usePartnerOffers(true);
  const create = useCreatePartnerPromo();
  const [offerId, setOfferId] = useState("");
  const [type, setType] = useState("percent");
  const published = (offers.data ?? []).filter((o) => o.status === "published");

  return (
    <Card className="space-y-3 p-4 shadow-sm">
      <div>
        <h2 className="font-serif text-2xl">
          {t("partner.coupons.offerTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("partner.coupons.offerDetail")}
        </p>
      </div>
      {published.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("partner.coupons.noOffer")}
        </p>
      ) : (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const d = new FormData(e.currentTarget);
            const code = String(d.get("code") || "")
              .trim()
              .toUpperCase();
            const value = Number(d.get("discount_value") || 0);
            if (!code || !offerId || value <= 0) return;
            create.mutate(
              {
                partner_id: partnerId,
                code,
                kind: "offer_redemption",
                offer_id: offerId,
                discount_type: type,
                discount_value:
                  type === "amount" ? Math.round(value * 100) : value,
                currency: type === "amount" ? "eur" : null,
                max_uses: d.get("max_uses") ? Number(d.get("max_uses")) : null,
              },
              {
                onSuccess: () =>
                  toast.success(t("partner.coupons.createdToast", { code })),
                onError: (err) => toast.error(errorMessage(err)),
              },
            );
            e.currentTarget.reset();
            setOfferId("");
          }}
        >
          <div className="space-y-1.5">
            <Label>{t("partner.coupons.scope.offer")}</Label>
            <Select value={offerId} onValueChange={setOfferId}>
              <SelectTrigger
                className="w-48"
                aria-label={t("partner.coupons.scope.offer")}
              >
                <SelectValue placeholder={t("partner.coupons.choose")} />
              </SelectTrigger>
              <SelectContent>
                {published.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="oc-code">{t("partner.coupons.code")}</Label>
            <Input
              id="oc-code"
              name="code"
              placeholder="SPA30"
              className="w-36 uppercase"
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t("partner.coupons.type")}</Label>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger
                className="w-36"
                aria-label={t("partner.coupons.type")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="percent">
                  {t("partner.coupons.typePercent")}
                </SelectItem>
                <SelectItem value="amount">
                  {t("partner.coupons.typeAmount")}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="oc-value">{t("partner.coupons.value")}</Label>
            <Input
              id="oc-value"
              name="discount_value"
              type="number"
              min="0"
              step="0.01"
              className="w-24"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="oc-max">{t("partner.coupons.max")}</Label>
            <Input
              id="oc-max"
              name="max_uses"
              type="number"
              min="1"
              placeholder="\u221e"
              className="w-20"
            />
          </div>
          <Button type="submit" disabled={create.isPending}>
            {t("partner.coupons.create")}
          </Button>
        </form>
      )}
    </Card>
  );
}
