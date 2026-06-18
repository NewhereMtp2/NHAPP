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
import { errorMessage } from "@/lib/errors";
import {
  useCreatePartnerPromo,
  usePartnerEvents,
  usePartnerPromos,
} from "@/lib/queries";
import type { PartnerOutletContext } from "@/routes/partner/layout";

// Partner-owned coupons (ADR-025, partner.md): single-use % off the subscription, and %/fixed
// coupons scoped to a paid event with a redeem cap. All listed with a copyable code.
export default function PartnerCouponsRoute() {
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
          <h2 className="font-serif text-2xl">Créer un coupon d'abonnement</h2>
          <p className="text-sm text-muted-foreground">
            Une réduction sur l'abonnement NewHere, à partager avec votre
            communauté. Le code s'applique au paiement de l'abonnement.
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
                onSuccess: () => toast.success(`Coupon ${code} créé.`),
                onError: (err) => toast.error(errorMessage(err)),
              },
            );
            e.currentTarget.reset();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="code">Code</Label>
            <Input
              id="code"
              name="code"
              placeholder="ACME20"
              className="w-44 uppercase"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="discount_value">Réduction (%)</Label>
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
            Créer le coupon
          </Button>
        </form>
      </Card>

      <EventCouponForm partnerId={partner.id} />

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Mes coupons</h2>
        {list.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Ticket />
              </EmptyMedia>
              <EmptyTitle>Aucun coupon</EmptyTitle>
              <EmptyDescription>
                Créez un coupon ci-dessus pour offrir une réduction sur
                l'abonnement.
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
                    ? `−${(p.discount_value / 100).toFixed(2)} €`
                    : `−${p.discount_value}%`}
                </Badge>
                <Badge variant="outline" className="font-normal">
                  {p.kind === "event_payment" ? "Événement" : "Abonnement"}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {p.used_count}
                  {p.max_uses != null ? `/${p.max_uses}` : ""} utilisation(s)
                  {p.status !== "active" ? ` · ${p.status}` : ""}
                </span>
              </div>
              <Button size="sm" variant="outline" onClick={() => copy(p.code)}>
                {copied === p.code ? (
                  <Check className="mr-1.5 size-4" />
                ) : (
                  <Copy className="mr-1.5 size-4" />
                )}
                Copier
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
  const events = usePartnerEvents(true);
  const create = useCreatePartnerPromo();
  const [eventId, setEventId] = useState("");
  const [type, setType] = useState("percent");
  const paid = (events.data ?? []).filter((e) => !e.is_free);

  return (
    <Card className="space-y-3 p-4 shadow-sm">
      <div>
        <h2 className="font-serif text-2xl">Créer un coupon événement</h2>
        <p className="text-sm text-muted-foreground">
          Une réduction (% ou montant fixe) sur le billet d'un de vos événements
          payants, avec un nombre d'utilisations maximum.
        </p>
      </div>
      {paid.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Aucun événement payant. Créez-en un pour proposer un coupon.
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
                discount_value: type === "amount" ? Math.round(value * 100) : value,
                currency: type === "amount" ? "eur" : null,
                max_uses: d.get("max_uses") ? Number(d.get("max_uses")) : null,
              },
              {
                onSuccess: () => toast.success(`Coupon ${code} créé.`),
                onError: (err) => toast.error(errorMessage(err)),
              },
            );
            e.currentTarget.reset();
            setEventId("");
          }}
        >
          <div className="space-y-1.5">
            <Label>Événement</Label>
            <Select value={eventId} onValueChange={setEventId}>
              <SelectTrigger className="w-48" aria-label="Événement">
                <SelectValue placeholder="Choisir…" />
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
            <Label htmlFor="ec-code">Code</Label>
            <Input
              id="ec-code"
              name="code"
              placeholder="GIG10"
              className="w-36 uppercase"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger className="w-36" aria-label="Type de réduction">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="percent">Pourcentage (%)</SelectItem>
                <SelectItem value="amount">Montant (€)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ec-value">Valeur</Label>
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
            <Label htmlFor="ec-max">Max</Label>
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
            Créer le coupon
          </Button>
        </form>
      )}
    </Card>
  );
}
