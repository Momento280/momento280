import { useSuspenseQuery } from "@tanstack/react-query";
import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CalendarHeart, Plus } from "lucide-react";
import { format } from "date-fns";
import { useRef, useState } from "react";
import { meQuery, weddingsQuery, type Wedding } from "@/lib/queries";
import { isPdfPath } from "@/lib/media";
import { WEDDING_STATUSES, labelOf } from "@/lib/labels";
import { dateLocale, daysUntil, formatDate, localDay, sortByNearestDate } from "@/lib/rules";
import { cn } from "@/lib/utils";
import { EmptyState, MediaImage, PageHeader, Pill } from "@/components/bits";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { getLang, tr } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/mis-bodas")({
  loader: ({ context }) => context.queryClient.ensureQueryData(weddingsQuery),
  head: () => ({
    meta: [
      { title: tr("Mis bodas · Momento280") },
      { name: "description", content: tr("Tus bodas asignadas en Momento280.") },
    ],
  }),
  component: MyWeddings,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const WEDDING_DAY =
  "relative font-semibold after:pointer-events-none after:absolute after:bottom-0.5 after:left-1/2 after:size-1.5 after:-translate-x-1/2 after:rounded-full after:bg-gold";

function MyWeddings() {
  const { data } = useSuspenseQuery(weddingsQuery);
  const { data: me } = useSuspenseQuery(meQuery);
  const weddings = sortByNearestDate(data);
  const cards = useRef(new Map<string, HTMLElement>());
  /** The day picked in the calendar; its weddings are highlighted. */
  const [picked, setPicked] = useState<string | null>(null);

  function show(date: string) {
    setPicked(date);
    const first = weddings.find((w) => w.wedding_date === date);
    if (first) cards.current.get(first.id)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  return (
    <div>
      <PageHeader eyebrow={tr("Wedding planner")} title={tr("Mis bodas")}>
        {me?.role === "planner" && (
          <Button asChild variant="gold">
            <Link to="/nueva-boda">
              <Plus /> {tr("Nueva boda")}
            </Link>
          </Button>
        )}
      </PageHeader>
      {weddings.length === 0 ? (
        <EmptyState
          title={tr("Aún no tienes bodas asignadas")}
          hint={tr("Crea tu primera boda con «Nueva boda» o espera a que el equipo te asigne una.")}
        />
      ) : (
        <>
          <ClientOnly fallback={<div className="mb-6 h-80 rounded-2xl border bg-card" />}>
            <WeddingsCalendar weddings={weddings} picked={picked} onPick={show} />
          </ClientOnly>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {weddings.map((w) => {
              const left = daysUntil(w.wedding_date);
              return (
                <Link
                  key={w.id}
                  ref={(el) => {
                    if (el) cards.current.set(w.id, el);
                    else cards.current.delete(w.id);
                  }}
                  to="/bodas/$bodaId"
                  params={{ bodaId: w.id }}
                  data-testid="wedding-card"
                  data-picked={picked === w.wedding_date ? "true" : "false"}
                  className={cn(
                    "group overflow-hidden rounded-2xl border bg-card shadow-soft transition-colors hover:border-gold",
                    picked === w.wedding_date && "border-gold ring-3 ring-gold/40",
                  )}
                >
                  <MediaImage
                    path={w.couple_photo_path ?? w.moodboard.find((p) => !isPdfPath(p)) ?? null}
                    alt={w.name}
                    className="aspect-[16/10] w-full"
                  />
                  <div className="p-5">
                    <Pill tone="gold">{labelOf(WEDDING_STATUSES, w.status)}</Pill>
                    <h2 className="mt-3 text-3xl">{w.name}</h2>
                    <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
                      <CalendarHeart className="size-4" /> {formatDate(w.wedding_date)}
                    </p>
                    <p className="mt-4 flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">
                        {left >= 0 ? tr("Faltan {0} días", { 0: left }) : tr("Celebrada")}
                      </span>
                      <span className="flex items-center gap-1 font-medium">
                        {tr("Abrir")}{" "}
                        <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

function WeddingsCalendar({
  weddings,
  picked,
  onPick,
}: {
  weddings: Wedding[];
  picked: string | null;
  onPick: (date: string) => void;
}) {
  // Opens on the month of the nearest wedding (the list comes sorted that way).
  const [month, setMonth] = useState(() =>
    weddings[0] ? localDay(weddings[0].wedding_date) : new Date(),
  );
  const days = weddings.map((w) => localDay(w.wedding_date));
  const inMonth = weddings
    .filter((w) => w.wedding_date.startsWith(format(month, "yyyy-MM")))
    .sort((a, b) => a.wedding_date.localeCompare(b.wedding_date));
  return (
    <section
      aria-label={tr("Calendario de bodas")}
      className="mb-6 grid gap-4 rounded-2xl border bg-card p-4 shadow-soft sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-6 sm:p-5"
    >
      <Calendar
        mode="single"
        locale={dateLocale()}
        weekStartsOn={1}
        month={month}
        onMonthChange={setMonth}
        {...(picked ? { selected: localDay(picked) } : {})}
        modifiers={{ boda: days }}
        modifiersClassNames={{ boda: WEDDING_DAY }}
        onDayClick={(day, modifiers) => {
          if (modifiers["boda"]) onPick(format(day, "yyyy-MM-dd"));
        }}
        className="mx-auto bg-transparent p-0"
      />
      <div className="min-w-0">
        <p className="eyebrow mb-2">
          {tr("Bodas en")}{" "}
          {format(month, getLang() === "en" ? "MMMM yyyy" : "MMMM 'de' yyyy", {
            locale: dateLocale(),
          })}
        </p>
        {inMonth.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {tr("Ninguna boda este mes. Los días con boda llevan un punto dorado.")}
          </p>
        ) : (
          <ul className="grid gap-1.5">
            {inMonth.map((w) => (
              <li key={w.id}>
                <button
                  type="button"
                  onClick={() => onPick(w.wedding_date)}
                  className="grid w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-secondary"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gold-soft font-display text-lg text-gold-foreground">
                    {localDay(w.wedding_date).getDate()}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{w.name}</span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {labelOf(WEDDING_STATUSES, w.status)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
