import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  useEventRevenue,
  usePaymentSummary,
  useRevenueBreakdown,
  useSubscriptions,
} from "@/lib/queries";
import { useFormat } from "@/lib/use-format";
import { useVocabulary } from "@/lib/use-vocabulary";

function SummaryCard() {
  const { t } = useTranslation();
  const f = useFormat();
  const vocab = useVocabulary();
  const { data } = usePaymentSummary();
  if (!data) return null;
  const cells = [
    {
      label: t("admin.payments.grossTickets"),
      value: f.price(data.gross_cents),
    },
    {
      label: t("admin.payments.refunded"),
      value: f.price(data.refunded_cents),
    },
    { label: t("admin.payments.net"), value: f.price(data.net_cents) },
    {
      label: t("admin.payments.gross30d"),
      value: f.price(data.gross_cents_30d),
    },
  ];
  return (
    <Card className="grid grid-cols-2 gap-2 p-3 text-sm shadow-sm sm:grid-cols-4">
      {cells.map((c) => (
        <div key={c.label}>
          <div className="font-serif text-xl">{c.value}</div>
          <div className="text-xs text-muted-foreground">{c.label}</div>
        </div>
      ))}
      <div className="col-span-2 text-xs text-muted-foreground sm:col-span-4">
        {t("admin.payments.breakdown")} :{" "}
        {data.subscriptions
          .map(
            (s) =>
              `${vocab.label("plan", s.plan)}/${vocab.label("subStatus", s.status)} ×${s.count}`,
          )
          .join(" · ") || "—"}
      </div>
    </Card>
  );
}

function EventRevenueTable() {
  const { t } = useTranslation();
  const f = useFormat();
  const { data, error, isLoading } = useEventRevenue();
  if (error)
    return <p className="text-sm text-destructive">{errorMessage(error)}</p>;
  if (isLoading)
    return (
      <p className="text-sm text-muted-foreground">{t("state.loading")}</p>
    );

  return (
    <ResponsiveTable
      rows={data ?? []}
      getRowKey={(r) => r.occurrence_id}
      empty={t("admin.payments.noSales")}
      columns={[
        {
          key: "event",
          header: t("admin.matching.col.event"),
          cell: (r) => <span className="font-medium">{r.event_title}</span>,
        },
        {
          key: "date",
          header: t("field.date"),
          cell: (r) => (
            <span className="whitespace-nowrap text-muted-foreground">
              {f.dateTime(r.start_at)}
            </span>
          ),
        },
        {
          key: "tickets",
          header: t("admin.payments.tickets"),
          cell: (r) => r.tickets_paid,
        },
        {
          key: "refunded",
          header: t("admin.payments.refundedShort"),
          cell: (r) => r.tickets_refunded,
        },
        {
          key: "gross",
          header: t("admin.payments.gross"),
          cell: (r) => f.price(r.gross_cents, r.currency),
        },
        {
          key: "net",
          header: t("admin.payments.net"),
          cell: (r) => f.price(r.net_cents, r.currency),
        },
      ]}
    />
  );
}

function SubscriptionsTable() {
  const { t } = useTranslation();
  const f = useFormat();
  const vocab = useVocabulary();
  const { data, error, isLoading } = useSubscriptions();
  if (error)
    return <p className="text-sm text-destructive">{errorMessage(error)}</p>;
  if (isLoading)
    return (
      <p className="text-sm text-muted-foreground">{t("state.loading")}</p>
    );

  return (
    <ResponsiveTable
      rows={data ?? []}
      getRowKey={(s) => `${s.user_id}-${s.plan}-${s.current_period_end ?? ""}`}
      empty={t("admin.payments.noSubscriptions")}
      columns={[
        {
          key: "email",
          header: t("field.email"),
          cell: (s) => <span className="font-medium">{s.email}</span>,
        },
        {
          key: "plan",
          header: t("admin.payments.plan"),
          cell: (s) => vocab.label("plan", s.plan),
        },
        {
          key: "status",
          header: t("field.status"),
          // The *effective* state, never the raw column: a row still marked `active` with a
          // period end three weeks ago used to read "active" (ADR-081).
          cell: (s) => (
            <span className="inline-flex items-center gap-1.5">
              <Badge
                variant={s.status === "active" ? "secondary" : "outline"}
                className="font-sans font-normal"
              >
                {vocab.label("subStatus", s.status)}
              </Badge>
              {s.status !== s.stored_status && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="cursor-help text-xs text-muted-foreground">
                      ⓘ
                    </span>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs">
                    {t("admin.payments.staleRow", {
                      stored: vocab.label("subStatus", s.stored_status),
                    })}
                  </TooltipContent>
                </Tooltip>
              )}
            </span>
          ),
        },
        {
          key: "periodEnd",
          header: t("admin.payments.periodEnd"),
          cell: (s) => (
            <span className="text-muted-foreground">
              {s.current_period_end ? f.date(s.current_period_end) : "—"}
            </span>
          ),
        },
        {
          key: "promo",
          header: t("admin.payments.promo"),
          cell: (s) => (
            <span className="text-muted-foreground">{s.promo_code ?? "—"}</span>
          ),
        },
      ]}
    />
  );
}

// "Combien rapporte quoi" — the per-occurrence list answers it one event at a time, which is not
// the same question (ADR-087). Category / partner / month share one table because the shape of the
// answer is identical; only the grouping changes.
function RevenueBreakdownTable() {
  const { t } = useTranslation();
  const f = useFormat();
  const [by, setBy] = useState<"category" | "partner" | "month">("category");
  const [since, setSince] = useState("");
  const [until, setUntil] = useState("");
  const { data, error, isLoading } = useRevenueBreakdown(by, since, until);
  const total = (data ?? []).reduce((n, r) => n + r.net_cents, 0);

  return (
    <div className="space-y-3">
      <Card className="flex flex-wrap items-end gap-3 p-3">
        <div className="space-y-1.5">
          <Label>{t("admin.payments.groupBy")}</Label>
          <Tabs value={by} onValueChange={(v) => setBy(v as typeof by)}>
            <TabsList>
              <TabsTrigger value="category">{t("field.category")}</TabsTrigger>
              <TabsTrigger value="partner">
                {t("admin.payments.byPartner")}
              </TabsTrigger>
              <TabsTrigger value="month">
                {t("admin.payments.byMonth")}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="rev-since">{t("finder.from")}</Label>
          <Input
            id="rev-since"
            type="date"
            value={since}
            onChange={(e) => setSince(e.target.value)}
            className="w-auto"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="rev-until">{t("admin.payments.until")}</Label>
          <Input
            id="rev-until"
            type="date"
            value={until}
            onChange={(e) => setUntil(e.target.value)}
            className="w-auto"
          />
        </div>
        <div className="ml-auto text-right">
          <div className="font-serif text-xl">{f.price(total)}</div>
          <div className="text-xs text-muted-foreground">
            {t("admin.payments.netOverPeriod")}
          </div>
        </div>
      </Card>
      {error ? (
        <p className="text-sm text-destructive">{errorMessage(error)}</p>
      ) : isLoading ? (
        <p className="text-sm text-muted-foreground">{t("state.loading")}</p>
      ) : (
        <ResponsiveTable
          rows={data ?? []}
          getRowKey={(r) => r.key}
          empty={t("admin.payments.noSales")}
          columns={[
            {
              key: "label",
              header: t("admin.payments.groupBy"),
              cell: (r) => <span className="font-medium">{r.label}</span>,
            },
            {
              key: "orders",
              header: t("admin.payments.orders"),
              cell: (r) => r.orders_paid,
            },
            {
              key: "gross",
              header: t("admin.payments.grossTickets"),
              cell: (r) => f.price(r.gross_cents),
            },
            {
              key: "refunded",
              header: t("admin.payments.refunded"),
              cell: (r) => (
                <span
                  className={r.refunded_cents > 0 ? "text-destructive" : ""}
                >
                  {f.price(r.refunded_cents)}
                </span>
              ),
            },
            {
              key: "net",
              header: t("admin.payments.net"),
              cell: (r) => (
                <span className="font-medium">{f.price(r.net_cents)}</span>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}

export function AdminPayments() {
  const { t } = useTranslation();
  const [view, setView] = useState<"events" | "breakdown" | "subs">("events");
  return (
    <div className="space-y-3">
      <h1 className="font-serif text-3xl">{t("admin.payments.title")}</h1>
      <SummaryCard />
      <Tabs value={view} onValueChange={(v) => setView(v as typeof view)}>
        <TabsList>
          <TabsTrigger value="events">
            {t("admin.payments.tab.events")}
          </TabsTrigger>
          <TabsTrigger value="breakdown">
            {t("admin.payments.tab.breakdown")}
          </TabsTrigger>
          <TabsTrigger value="subs">
            {t("admin.payments.tab.subscriptions")}
          </TabsTrigger>
        </TabsList>
      </Tabs>
      {view === "events" ? (
        <EventRevenueTable />
      ) : view === "breakdown" ? (
        <RevenueBreakdownTable />
      ) : (
        <SubscriptionsTable />
      )}
    </div>
  );
}
