import { CalendarX, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import { PurchaseLinkDialog } from "@/components/account/purchase-link-dialog";
import { EventCard } from "@/components/events/event-card";
import { useTicketPurchase } from "@/components/events/use-ticket-purchase";
import { EventRating } from "@/components/matching/event-rating";
import { MatchPanel } from "@/components/matching/match-panel";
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
import { PageHeader } from "@/components/ui/page-header";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { MatchingFormDialog } from "@/components/matching/matching-form-dialog";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  type EventSummary,
  type MyRegistration,
  useCancelRegistration,
  useCategories,
  useInfiniteFilteredEvents,
  useMyRegistrations,
  useRegisterToEvent,
  useSetMatchable,
} from "@/lib/queries";
import { useFormat } from "@/lib/use-format";

// "Événements": my bookings + a finder to browse the catalog with filters (user.md).
export default function RegistrationsRoute() {
  const { t } = useTranslation();
  return (
    <Tabs defaultValue="find" className="space-y-4">
      <PageHeader
        eyebrow="Montpellier"
        title={t("myEvents.title")}
        accent={t("myEvents.accent")}
        subtitle={t("myEvents.subtitle")}
      />
      <TabsList>
        <TabsTrigger value="find">{t("myEvents.tab.find")}</TabsTrigger>
        <TabsTrigger value="mine">{t("myEvents.tab.mine")}</TabsTrigger>
      </TabsList>
      <TabsContent value="find">
        <FindEvents />
      </TabsContent>
      <TabsContent value="mine" className="space-y-2">
        <PurchaseLinkDialog />
        <MyBookings />
      </TabsContent>
    </Tabs>
  );
}

function MyBookings() {
  const { t } = useTranslation();
  const registrations = useMyRegistrations();
  const list = registrations.data ?? [];

  // Upcoming first, past in their own section below (client feedback 2026-08-17): a list that
  // mixes them buries the next outing under everything already attended.
  const { upcoming, past } = useMemo(() => {
    const now = Date.now();
    const up: MyRegistration[] = [];
    const done: MyRegistration[] = [];
    for (const r of list) {
      (new Date(r.start_at).getTime() >= now ? up : done).push(r);
    }
    up.sort((a, b) => a.start_at.localeCompare(b.start_at)); // soonest first
    done.sort((a, b) => b.start_at.localeCompare(a.start_at)); // most recent first
    return { upcoming: up, past: done };
  }, [list]);

  if (list.length === 0)
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CalendarX />
          </EmptyMedia>
          <EmptyTitle>{t("myEvents.empty.title")}</EmptyTitle>
          <EmptyDescription>{t("myEvents.empty.detail")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );

  return (
    <div className="space-y-6">
      {upcoming.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
            {t("myEvents.upcoming")}
          </h2>
          {upcoming.map((r) => (
            <BookingCard key={r.occurrence_id} registration={r} />
          ))}
        </section>
      )}
      {past.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
              {t("myEvents.past")}
            </h2>
            <p className="text-xs text-muted-foreground">
              {t("myEvents.pastHint")}
            </p>
          </div>
          {past.map((r) => (
            <BookingCard key={r.occurrence_id} registration={r} />
          ))}
        </section>
      )}
    </div>
  );
}

function BookingCard({ registration: r }: { registration: MyRegistration }) {
  const { t } = useTranslation();
  const f = useFormat();
  const setMatchable = useSetMatchable();
  const [matchingOpen, setMatchingOpen] = useState(false);
  const cancelReg = useCancelRegistration();
  const busy = setMatchable.isPending || cancelReg.isPending;

  function doCancel() {
    cancelReg.mutate(r.occurrence_id, {
      onSuccess: () =>
        toast.success(t("event.toast.cancelled", { title: r.event_title })),
      onError: (e) => toast.error(errorMessage(e)),
    });
  }

  return (
    <Card className="space-y-2 p-3 shadow-sm transition hover:shadow-md">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm">
          {/* The switch and the cancel button sit outside the link: an occurrence has no page
              of its own, so the title opens the event (same target as the finder's card). */}
          <Link
            to={`/app/events/${r.event_slug}`}
            className="group block"
            aria-label={t("event.card.viewAria", { title: r.event_title })}
          >
            <div className="flex items-center gap-1.5 font-serif text-lg leading-tight">
              <span className="group-hover:underline">{r.event_title}</span>
              {r.access === "paid" && (
                <Badge variant="secondary" className="font-sans font-normal">
                  {t("myEvents.paid")}
                </Badge>
              )}
            </div>
            <div className="text-muted-foreground">
              {f.dateTime(r.start_at)}
              {r.attendance_status === "attended"
                ? ` · ${t("myEvents.attended")}`
                : ""}
            </div>
          </Link>
          {/* The label explains what opting in actually does — it is the product's whole point
              and it used to be a bare switch with no explanation (client feedback 2026-08-17). */}
          <Tooltip>
            <TooltipTrigger asChild>
              <label className="mt-1 flex w-fit cursor-help items-center gap-1.5 text-xs text-muted-foreground">
                <Switch
                  checked={r.is_matchable}
                  disabled={busy}
                  onCheckedChange={(v) =>
                    // On → B-5 form (ADR-095); off → immediate.
                    v === true
                      ? setMatchingOpen(true)
                      : setMatchable.mutate({
                          occurrenceId: r.occurrence_id,
                          optIn: false,
                        })
                  }
                  aria-label={t("myEvents.matchable")}
                />
                {t("myEvents.matchable")}
              </label>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">
              {t("myEvents.matchableHint")}
            </TooltipContent>
          </Tooltip>
          <MatchingFormDialog
            occurrenceId={r.occurrence_id}
            open={matchingOpen}
            onOpenChange={setMatchingOpen}
          />
        </div>
        {/* Paid admissions are refunded via the organizer (occurrence cancel), not self-cancelled. */}
        {r.access === "free" && (
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={doCancel}
          >
            {t("action.cancel")}
          </Button>
        )}
      </div>
      {r.attendance_status === "attended" && (
        <>
          <EventRating occurrenceId={r.occurrence_id} value={r.event_rating} />
          <MatchPanel occurrenceId={r.occurrence_id} />
        </>
      )}
    </Card>
  );
}

function FindEvents() {
  const { t } = useTranslation();
  const categories = useCategories();
  const [category, setCategory] = useState("all");
  const [price, setPrice] = useState("all"); // all | free | paid
  const [date, setDate] = useState("");
  const registrations = useMyRegistrations();
  const register = useRegisterToEvent();
  const purchase = useTicketPurchase();
  const busy = register.isPending || purchase.pending;

  const events = useInfiniteFilteredEvents({
    category: category === "all" ? undefined : category,
    isFree: price === "all" ? undefined : price === "free",
    startAfter: date ? new Date(date).toISOString() : undefined,
  });
  const registeredEventIds = new Set(
    (registrations.data ?? []).map((r) => r.event_id),
  );
  const list = events.data?.pages.flat() ?? [];

  function doRegister(ev: EventSummary) {
    register.mutate(ev.slug, {
      onSuccess: () =>
        toast.success(t("event.toast.registered", { title: ev.title })),
      onError: (e) => toast.error(errorMessage(e)),
    });
  }
  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-end gap-3 p-3">
        <div className="flex flex-col gap-1.5">
          <Label>{t("field.category")}</Label>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger className="w-44" aria-label={t("field.category")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("finder.category.all")}</SelectItem>
              {(categories.data ?? []).map((c) => (
                <SelectItem key={c.slug} value={c.slug}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>{t("finder.price")}</Label>
          <Select value={price} onValueChange={setPrice}>
            <SelectTrigger className="w-36" aria-label={t("finder.price")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("finder.price.all")}</SelectItem>
              <SelectItem value="free">{t("finder.price.free")}</SelectItem>
              <SelectItem value="paid">{t("finder.price.paid")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="find-date">{t("finder.from")}</Label>
          <Input
            id="find-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-auto"
          />
        </div>
      </Card>

      {list.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Search />
            </EmptyMedia>
            <EmptyTitle>{t("finder.empty.title")}</EmptyTitle>
            <EmptyDescription>{t("finder.empty.detail")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((e) => (
              <EventCard
                key={e.id}
                event={e}
                registered={registeredEventIds.has(e.id)}
                busy={busy}
                onRegister={doRegister}
                onBuy={purchase.start}
              />
            ))}
          </div>
          {events.hasNextPage && (
            <div className="flex justify-center pt-1">
              <Button
                variant="outline"
                onClick={() => void events.fetchNextPage()}
                disabled={events.isFetchingNextPage}
              >
                {events.isFetchingNextPage
                  ? t("state.loading")
                  : t("action.loadMore")}
              </Button>
            </div>
          )}
        </>
      )}
      {purchase.dialog}
    </div>
  );
}
