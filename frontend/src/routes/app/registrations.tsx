import { CalendarX, Search } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import { EventCard } from "@/components/events/event-card";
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
import { errorMessage } from "@/lib/errors";
import {
  type EventSummary,
  useBuyTicket,
  useCancelRegistration,
  useCategories,
  useInfiniteFilteredEvents,
  useMyRegistrations,
  useRegisterToEvent,
  useSetMatchable,
} from "@/lib/queries";

// "Événements": my bookings + a finder to browse the catalog with filters (user.md).
export default function RegistrationsRoute() {
  return (
    <Tabs defaultValue="find" className="space-y-4">
      <PageHeader
        eyebrow="Montpellier · à venir"
        title="Tes"
        accent="événements"
        subtitle="Tes inscriptions, et de quoi trouver ta prochaine sortie."
      />
      <TabsList>
        <TabsTrigger value="find">Trouver des événements</TabsTrigger>
        <TabsTrigger value="mine">Mes inscriptions</TabsTrigger>
      </TabsList>
      <TabsContent value="find">
        <FindEvents />
      </TabsContent>
      <TabsContent value="mine">
        <MyBookings />
      </TabsContent>
    </Tabs>
  );
}

function MyBookings() {
  const registrations = useMyRegistrations();
  const setMatchable = useSetMatchable();
  const cancelReg = useCancelRegistration();
  const busy = setMatchable.isPending || cancelReg.isPending;
  const list = registrations.data ?? [];

  function doCancel(occurrenceId: string, title: string) {
    cancelReg.mutate(occurrenceId, {
      onSuccess: () => toast.success(`Inscription annulée : ${title}.`),
      onError: (e) => toast.error(errorMessage(e)),
    });
  }

  if (list.length === 0)
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CalendarX />
          </EmptyMedia>
          <EmptyTitle>Aucune inscription</EmptyTitle>
          <EmptyDescription>
            Tes événements à venir et passés apparaîtront ici. Trouve ton premier
            événement dans l'onglet « Trouver ».
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );

  return (
    <div className="space-y-3">
      {list.map((r) => (
        <Card
          key={r.occurrence_id}
          className="space-y-2 p-3 shadow-sm transition hover:shadow-md"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm">
              {/* The switch and the cancel button sit outside the link: an occurrence has no page
                  of its own, so the title opens the event (same target as the finder's card). */}
              <Link
                to={`/app/events/${r.event_slug}`}
                className="group block"
                aria-label={`Voir ${r.event_title}`}
              >
                <div className="flex items-center gap-1.5 font-serif text-lg leading-tight">
                  <span className="group-hover:underline">{r.event_title}</span>
                  {r.access === "paid" && (
                    <Badge variant="secondary" className="font-sans font-normal">
                      Payé
                    </Badge>
                  )}
                </div>
                <div className="text-muted-foreground">
                  {new Date(r.start_at).toLocaleString()}
                  {r.attendance_status === "attended" ? " · présent ✓" : ""}
                </div>
              </Link>
              <label className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                <Switch
                  checked={r.is_matchable}
                  disabled={busy}
                  onCheckedChange={(v) =>
                    setMatchable.mutate({
                      occurrenceId: r.occurrence_id,
                      optIn: v === true,
                    })
                  }
                  aria-label="Visible pour les rencontres"
                />
                Visible pour les rencontres
              </label>
            </div>
            {/* Paid admissions are refunded via the organizer (occurrence cancel), not self-cancelled. */}
            {r.access === "free" && (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => doCancel(r.occurrence_id, r.event_title)}
              >
                Annuler
              </Button>
            )}
          </div>
          {r.attendance_status === "attended" && (
            <>
              <EventRating
                occurrenceId={r.occurrence_id}
                value={r.event_rating}
              />
              <MatchPanel occurrenceId={r.occurrence_id} />
            </>
          )}
        </Card>
      ))}
    </div>
  );
}

function FindEvents() {
  const categories = useCategories();
  const [category, setCategory] = useState("all");
  const [price, setPrice] = useState("all"); // all | free | paid
  const [date, setDate] = useState("");
  const registrations = useMyRegistrations();
  const register = useRegisterToEvent();
  const buyTicket = useBuyTicket();
  const busy = register.isPending || buyTicket.isPending;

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
      onSuccess: () => toast.success(`Inscription confirmée : ${ev.title}.`),
      onError: (e) => toast.error(errorMessage(e)),
    });
  }
  function doBuyTicket(ev: EventSummary) {
    buyTicket.mutate(ev.slug, {
      onSuccess: () => toast.success(`Billet acheté (test) : ${ev.title}.`),
      onError: (e) => toast.error(errorMessage(e)),
    });
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-end gap-3 p-3">
        <div className="flex flex-col gap-1.5">
          <Label>Catégorie</Label>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger className="w-44" aria-label="Catégorie">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes</SelectItem>
              {(categories.data ?? []).map((c) => (
                <SelectItem key={c.slug} value={c.slug}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Tarif</Label>
          <Select value={price} onValueChange={setPrice}>
            <SelectTrigger className="w-36" aria-label="Tarif">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous</SelectItem>
              <SelectItem value="free">Gratuit</SelectItem>
              <SelectItem value="paid">Payant</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="find-date">À partir du</Label>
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
            <EmptyTitle>Aucun événement</EmptyTitle>
            <EmptyDescription>
              Aucun événement ne correspond à ces filtres. Élargis ta recherche.
            </EmptyDescription>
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
                onBuy={doBuyTicket}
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
                {events.isFetchingNextPage ? "Chargement…" : "Charger plus"}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
