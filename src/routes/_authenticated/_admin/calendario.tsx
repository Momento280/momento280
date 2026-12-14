import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { format, getDay, parse, startOfWeek } from "date-fns";
import { enGB, es } from "date-fns/locale";
import { Gem, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Calendar, dateFnsLocalizer, type View } from "react-big-calendar";
import "react-big-calendar/lib/css/react-big-calendar.css";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { localDay } from "@/lib/rules";
import {
  allWeddingClientsQuery,
  appointmentsQuery,
  meQuery,
  usersQuery,
  weddingsQuery,
} from "@/lib/queries";
import {
  APPOINTMENT_COLORS,
  CANCELLED_STATUS,
  APPOINTMENT_TYPES,
  roleLabel,
  WEDDING_STATUSES,
  WEDDING_STATUS_COLORS,
  labelOf,
} from "@/lib/labels";
import { Field, PageHeader, SimpleSelect } from "@/components/bits";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getLang, tr } from "@/lib/i18n";

type Appointment = Tables<"appointments">;
type Attendee = { user_id: string; name: string; email: string; role: string };
type Draft = {
  id: string | null;
  title: string;
  type: string;
  start: string;
  end: string;
  location: string;
  wedding: string;
  attendees: string[];
  description: string;
};
type CalEvent = {
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
  resource: { appointment: Appointment } | { weddingId: string; status: string };
};

const appointmentProps = (a: Appointment) => ({
  style: {
    backgroundColor: APPOINTMENT_COLORS[a.appointment_type] ?? "#8a8a8a",
    borderColor: "transparent",
  },
});

function EventLabel({ event }: { event: CalEvent }) {
  if (!("weddingId" in event.resource)) return <>{event.title}</>;
  return (
    <span className="flex items-center gap-1 font-medium">
      <Gem className="size-3 shrink-0" aria-hidden />{" "}
      <span className="truncate">
        {tr("Boda ·")} {event.title}
      </span>
    </span>
  );
}

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: (d: Date) => startOfWeek(d, { locale: es }),
  getDay,
  locales: { es, "en-GB": enGB },
});
const toInput = (d: Date) => format(d, "yyyy-MM-dd'T'HH:mm");
const messages = () => ({
  today: tr("Hoy"),
  previous: tr("Anterior"),
  next: tr("Siguiente"),
  month: tr("Mes"),
  week: tr("Semana"),
  day: tr("Día"),
  agenda: tr("Agenda"),
  date: tr("Fecha"),
  time: tr("Hora"),
  event: tr("Cita"),
  allDay: tr("Todo el día"),
  noEventsInRange: tr("No hay citas en estas fechas."),
  showMore: (n: number) => tr("+{0} más", { 0: n }),
});

export const Route = createFileRoute("/_authenticated/_admin/calendario")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(appointmentsQuery),
      context.queryClient.ensureQueryData(weddingsQuery),
    ]),
  head: () => ({
    meta: [
      { title: "Calendario · Momento280" },
      { name: "description", content: tr("Citas del equipo de Momento280.") },
    ],
  }),
  component: CalendarPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function CalendarPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: appointments } = useSuspenseQuery(appointmentsQuery);
  const { data: weddings } = useSuspenseQuery(weddingsQuery);
  const { data: users = [] } = useQuery(usersQuery);
  const { data: clients = [] } = useQuery(allWeddingClientsQuery);
  const { data: me } = useQuery(meQuery);
  const [view, setView] = useState<View>("month");
  const [date, setDate] = useState(() => new Date());
  const [draft, setDraft] = useState<Draft | null>(null);

  const events = useMemo<CalEvent[]>(
    () => [
      ...weddings.map((w) => ({
        title: w.name,
        start: localDay(w.wedding_date),
        end: localDay(w.wedding_date),
        allDay: true,
        resource: { weddingId: w.id, status: w.status },
      })),
      ...appointments.map((a) => ({
        title: a.title,
        start: new Date(a.start_at),
        end: new Date(a.end_at),
        allDay: false,
        resource: { appointment: a },
      })),
    ],
    [appointments, weddings],
  );
  const activeWeddings = weddings.filter(
    (w) => (w.status !== "entregado" && w.status !== CANCELLED_STATUS) || w.id === draft?.wedding,
  );
  const wedding = weddings.find((w) => w.id === draft?.wedding);
  const candidates = wedding
    ? users.filter(
        (u) =>
          u.id === wedding.planner_id ||
          clients.some((c) => c.wedding_id === wedding.id && c.user_id === u.id),
      )
    : [];

  function open(start: Date, end: Date) {
    const sameInstant = end.getTime() - start.getTime() >= 86_400_000 || start.getHours() === 0;
    const s = sameInstant
      ? new Date(start.getFullYear(), start.getMonth(), start.getDate(), 10)
      : start;
    const e = sameInstant ? new Date(s.getTime() + 3_600_000) : end;
    setDraft({
      id: null,
      title: "",
      type: "visita_tecnica",
      start: toInput(s),
      end: toInput(e),
      location: "",
      wedding: "none",
      attendees: [],
      description: "",
    });
  }
  function edit(a: Appointment) {
    const list = (Array.isArray(a.attendees) ? a.attendees : []) as Attendee[];
    setDraft({
      id: a.id,
      title: a.title,
      type: a.appointment_type,
      start: toInput(new Date(a.start_at)),
      end: toInput(new Date(a.end_at)),
      location: a.location ?? "",
      wedding: a.wedding_id ?? "none",
      attendees: list.map((x) => x.user_id),
      description: a.description ?? "",
    });
  }

  const save = useMutation({
    mutationFn: async (d: Draft) => {
      const start = new Date(d.start);
      const end = new Date(d.end);
      const attendees: Attendee[] = candidates
        .filter((u) => d.attendees.includes(u.id))
        .map((u) => ({ user_id: u.id, name: u.full_name, email: u.email, role: u.role ?? "" }));
      const row = {
        title: d.title.trim(),
        appointment_type: d.type,
        start_at: start.toISOString(),
        end_at: (end > start ? end : new Date(start.getTime() + 3_600_000)).toISOString(),
        location: d.location.trim() || null,
        wedding_id: d.wedding === "none" ? null : d.wedding,
        attendees,
        description: d.description.trim() || null,
        updated_at: new Date().toISOString(),
      };
      const previous = appointments.find((a) => a.id === d.id);
      const res = d.id
        ? await supabase
            .from("appointments")
            .update({
              ...row,
              ...(previous && previous.start_at !== row.start_at ? { reminder_sent: false } : {}),
            })
            .eq("id", d.id)
        : await supabase.from("appointments").insert({ ...row, created_by: me?.id ?? null });
      if (res.error) throw new Error(res.error.message);
    },
    onSuccess: () => {
      toast.success(tr("Cita guardada."));
      setDraft(null);
      void qc.invalidateQueries({ queryKey: ["appointments"] });
    },
    onError: () => toast.error(tr("No se ha podido guardar la cita.")),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("appointments").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      setDraft(null);
      void qc.invalidateQueries({ queryKey: ["appointments"] });
    },
    onError: () => toast.error(tr("No se ha podido eliminar la cita.")),
  });

  return (
    <div>
      <PageHeader eyebrow={tr("Equipo")} title={tr("Calendario")}>
        <Button
          variant="gold"
          onClick={() =>
            open(
              new Date(date.getFullYear(), date.getMonth(), date.getDate(), 10),
              new Date(date.getFullYear(), date.getMonth(), date.getDate(), 11),
            )
          }
        >
          <Plus /> {tr("Nueva cita")}
        </Button>
      </PageHeader>
      <div className="mb-4 grid gap-1.5 text-sm text-muted-foreground">
        <ul aria-label={tr("Citas")} className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <li className="w-14 text-xs tracking-widest uppercase">{tr("Citas")}</li>
          {APPOINTMENT_TYPES.map((t) => (
            <li key={t.value} className="flex items-center gap-1.5">
              <span
                className="size-2.5 rounded-full"
                style={{ backgroundColor: APPOINTMENT_COLORS[t.value] }}
              />{" "}
              {t.label}
            </li>
          ))}
        </ul>
        <ul aria-label={tr("Bodas")} className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <li className="w-14 text-xs tracking-widest uppercase">{tr("Bodas")}</li>
          {WEDDING_STATUSES.map((s) => (
            <li key={s.value} className="flex items-center gap-1.5">
              <Gem
                className="size-3.5"
                style={{ color: WEDDING_STATUS_COLORS[s.value]?.bg }}
                aria-hidden
              />{" "}
              {s.label}
            </li>
          ))}
        </ul>
      </div>
      <div className="m280-calendar rounded-xl border bg-card p-3 shadow-soft sm:p-4">
        <Calendar<CalEvent>
          localizer={localizer}
          culture={getLang() === "en" ? "en-GB" : "es"}
          events={events}
          view={view}
          onView={setView}
          date={date}
          onNavigate={setDate}
          views={["month", "week", "day"]}
          messages={messages()}
          selectable
          popup
          style={{ height: "72vh", minHeight: 520 }}
          onSelectSlot={(slot) => open(slot.start, slot.end)}
          allDayAccessor="allDay"
          components={{ event: EventLabel }}
          onSelectEvent={(e) =>
            "weddingId" in e.resource
              ? void navigate({ to: "/bodas/$bodaId", params: { bodaId: e.resource.weddingId } })
              : edit(e.resource.appointment)
          }
          tooltipAccessor={(e) =>
            "weddingId" in e.resource
              ? `Boda · ${e.title} · ${labelOf(WEDDING_STATUSES, e.resource.status)}`
              : e.title
          }
          eventPropGetter={(e) => {
            if (!("weddingId" in e.resource)) return appointmentProps(e.resource.appointment);
            const color = WEDDING_STATUS_COLORS[e.resource.status];
            return {
              className: "m280-wedding-event",
              ...(color ? { style: { backgroundColor: color.bg, color: color.fg } } : {}),
            };
          }}
        />
      </div>

      <Dialog open={draft !== null} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {draft?.id ? tr("Editar cita") : tr("Nueva cita")}
            </DialogTitle>
            <DialogDescription>
              {tr("Los asistentes reciben un email de recordatorio el día anterior.")}
            </DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={tr("Título")} className="sm:col-span-2">
                <Input
                  aria-label={tr("Título")}
                  placeholder={tr("Visita técnica finca, degustación…")}
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                />
              </Field>
              <Field label={tr("Tipo")}>
                <SimpleSelect
                  label={tr("Tipo de cita")}
                  value={draft.type}
                  onChange={(type) => setDraft({ ...draft, type })}
                  options={APPOINTMENT_TYPES}
                />
              </Field>
              <Field label={tr("Boda asociada")}>
                <SimpleSelect
                  label={tr("Boda asociada")}
                  value={draft.wedding}
                  onChange={(w) => setDraft({ ...draft, wedding: w, attendees: [] })}
                  options={[
                    { value: "none", label: tr("Sin boda") },
                    ...activeWeddings.map((w) => ({ value: w.id, label: w.name })),
                  ]}
                />
              </Field>
              <Field label={tr("Inicio")}>
                <Input
                  aria-label={tr("Inicio")}
                  type="datetime-local"
                  value={draft.start}
                  onChange={(e) => setDraft({ ...draft, start: e.target.value })}
                />
              </Field>
              <Field label={tr("Fin")}>
                <Input
                  aria-label={tr("Fin")}
                  type="datetime-local"
                  value={draft.end}
                  min={draft.start}
                  onChange={(e) => setDraft({ ...draft, end: e.target.value })}
                />
              </Field>
              <Field label={tr("Ubicación")} className="sm:col-span-2">
                <Input
                  aria-label={tr("Ubicación")}
                  placeholder={tr("Finca La Masia, Atelier Momento280…")}
                  value={draft.location}
                  onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                />
              </Field>
              <Field label={tr("Asistentes")} className="sm:col-span-2">
                {draft.wedding === "none" ? (
                  <p className="text-sm text-muted-foreground">
                    {tr("Elige una boda para invitar a su planner y a los novios.")}
                  </p>
                ) : candidates.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {tr("Esta boda aún no tiene planner ni novios con acceso.")}
                  </p>
                ) : (
                  <ul className="grid gap-2">
                    {candidates.map((u) => (
                      <li key={u.id}>
                        <label className="flex items-center gap-3 text-sm">
                          <Checkbox
                            checked={draft.attendees.includes(u.id)}
                            onCheckedChange={(v) =>
                              setDraft({
                                ...draft,
                                attendees:
                                  v === true
                                    ? [...draft.attendees, u.id]
                                    : draft.attendees.filter((x) => x !== u.id),
                              })
                            }
                          />
                          <span>
                            {u.full_name}{" "}
                            <span className="text-muted-foreground">· {roleLabel(u.role)}</span>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </Field>
              <Field label={tr("Notas")} className="sm:col-span-2">
                <Textarea
                  aria-label={tr("Notas")}
                  rows={3}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                />
              </Field>
            </div>
          )}
          <DialogFooter className="gap-2">
            {draft?.id && (
              <Button
                variant="outline"
                disabled={remove.isPending}
                onClick={() => draft.id && remove.mutate(draft.id)}
              >
                <Trash2 /> {tr("Eliminar")}
              </Button>
            )}
            <Button
              disabled={!draft?.title.trim() || !draft.start || !draft.end || save.isPending}
              onClick={() => draft && save.mutate(draft)}
            >
              {tr("Guardar cita")}
            </Button>
          </DialogFooter>
          {draft?.id && (
            <p className="text-xs text-muted-foreground">
              {labelOf(APPOINTMENT_TYPES, draft.type)}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
