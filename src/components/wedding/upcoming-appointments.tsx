import { useQuery } from "@tanstack/react-query";
import { CalendarClock, MapPin } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { weddingAppointmentsQuery } from "@/lib/queries";
import { APPOINTMENT_COLORS, APPOINTMENT_TYPES, labelOf } from "@/lib/labels";

/** Next appointments of a wedding. Renders nothing when there are none, unless a placeholder is wanted. */
export function UpcomingAppointments({ weddingId, showEmpty = false }: { weddingId: string; showEmpty?: boolean }) {
  const { data = [] } = useQuery(weddingAppointmentsQuery(weddingId));
  if (data.length === 0 && !showEmpty) return null;
  return (
    <section className="rounded-xl border bg-card p-5 shadow-soft">
      <h2 className="mb-4 flex items-center gap-2 text-2xl">
        <CalendarClock className="size-5 text-gold-deep" /> Próximas citas
      </h2>
      {data.length === 0 ? (
        <p className="text-sm text-muted-foreground">No hay citas previstas para esta boda.</p>
      ) : (
        <ul className="grid gap-3">
          {data.map((a) => (
            <li key={a.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
              <span className="mt-1.5 size-2.5 rounded-full" style={{ backgroundColor: APPOINTMENT_COLORS[a.appointment_type] ?? "#8a8a8a" }} />
              <div className="min-w-0">
                <p className="font-medium">{a.title}</p>
                <p className="text-sm text-muted-foreground">
                  {format(new Date(a.start_at), "EEEE d 'de' MMMM · HH:mm", { locale: es })} · {labelOf(APPOINTMENT_TYPES, a.appointment_type)}
                </p>
                {a.location && (
                  <p className="flex items-center gap-1 text-sm text-muted-foreground">
                    <MapPin className="size-3.5 shrink-0" /> <span className="truncate">{a.location}</span>
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
