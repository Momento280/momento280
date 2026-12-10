import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CalendarHeart } from "lucide-react";
import { weddingsQuery } from "@/lib/queries";
import { isPdfPath } from "@/lib/media";
import { WEDDING_STATUSES, labelOf } from "@/lib/labels";
import { daysUntil, formatDate } from "@/lib/rules";
import { EmptyState, MediaImage, PageHeader, Pill } from "@/components/bits";
import { RouteError, RouteNotFound } from "@/components/route-states";

export const Route = createFileRoute("/_authenticated/mis-bodas")({
  loader: ({ context }) => context.queryClient.ensureQueryData(weddingsQuery),
  head: () => ({ meta: [{ title: "Mis bodas · Momento280" }, { name: "description", content: "Tus bodas asignadas en Momento280." }] }),
  component: MyWeddings,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function MyWeddings() {
  const { data: weddings } = useSuspenseQuery(weddingsQuery);
  return (
    <div>
      <PageHeader eyebrow="Wedding planner" title="Mis bodas" />
      {weddings.length === 0 ? (
        <EmptyState title="Aún no tienes bodas asignadas" hint="Cuando el equipo te asigne una boda aparecerá aquí." />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {weddings.map((w) => {
            const left = daysUntil(w.wedding_date);
            return (
              <Link
                key={w.id}
                to="/bodas/$bodaId"
                params={{ bodaId: w.id }}
                className="group overflow-hidden rounded-2xl border bg-card shadow-soft transition-colors hover:border-gold"
              >
                <MediaImage path={w.moodboard.find((p) => !isPdfPath(p)) ?? null} alt={w.name} className="aspect-[16/10] w-full" />
                <div className="p-5">
                  <Pill tone="gold">{labelOf(WEDDING_STATUSES, w.status)}</Pill>
                  <h2 className="mt-3 text-3xl">{w.name}</h2>
                  <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
                    <CalendarHeart className="size-4" /> {formatDate(w.wedding_date)}
                  </p>
                  <p className="mt-4 flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{left >= 0 ? `Faltan ${left} días` : "Celebrada"}</span>
                    <span className="flex items-center gap-1 font-medium">
                      Abrir <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
