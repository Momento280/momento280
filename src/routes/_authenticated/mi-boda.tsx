import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { weddingsQuery } from "@/lib/queries";
import { daysUntil, formatDate } from "@/lib/rules";
import { EmptyState, MediaImage } from "@/components/bits";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { DesignsSection } from "@/components/wedding/designs-section";
import { Moodboard } from "@/components/wedding/moodboard";
import { SeatingSection } from "@/components/wedding/seating-section";
import { StatusSteps } from "@/components/wedding/status-steps";
import { TimelineSection } from "@/components/wedding/timeline-section";

export const Route = createFileRoute("/_authenticated/mi-boda")({
  loader: ({ context }) => context.queryClient.ensureQueryData(weddingsQuery),
  head: () => ({ meta: [{ title: "Mi boda · Momento280" }, { name: "description", content: "Todo sobre vuestra boda con Momento280." }] }),
  component: MyWedding,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function MyWedding() {
  const { data: weddings } = useSuspenseQuery(weddingsQuery);
  const wedding = weddings[0];
  if (!wedding) {
    return <EmptyState title="Vuestra boda aún no está disponible" hint="En cuanto el equipo la prepare, la veréis aquí." />;
  }
  const left = daysUntil(wedding.wedding_date);
  const names = wedding.name.replace(/^Boda\s+/i, "");

  return (
    <div className="mx-auto max-w-5xl">
      <section className="relative -mx-4 -mt-6 overflow-hidden bg-primary text-primary-foreground sm:mx-0 sm:mt-0 sm:rounded-3xl">
        {wedding.moodboard[0] && <MediaImage path={wedding.moodboard[0]} alt="" className="absolute inset-0 size-full opacity-40" />}
        <div className="relative px-6 py-16 text-center sm:py-24">
          <p className="text-xs tracking-[0.3em] text-gold uppercase">Vuestra boda</p>
          <h1 className="mt-4 text-5xl sm:text-7xl">{names}</h1>
          <p className="mt-4 font-display text-xl italic text-primary-foreground/85 sm:text-2xl">{formatDate(wedding.wedding_date)}</p>
          {left >= 0 && (
            <p className="mt-8 inline-flex items-baseline gap-2 rounded-full border border-gold/50 px-5 py-2 text-sm">
              <span className="font-display text-3xl text-gold">{left}</span> días para el gran día
            </p>
          )}
        </div>
      </section>

      <section className="mt-12">
        <p className="eyebrow">Cómo vamos</p>
        <h2 className="mt-1 mb-6 text-4xl">Estado general</h2>
        <div className="rounded-2xl border bg-card p-6 shadow-soft">
          <StatusSteps status={wedding.status} />
        </div>
      </section>

      <section className="mt-14">
        <p className="eyebrow">Vuestras piezas</p>
        <h2 className="mt-1 mb-2 text-4xl">Diseños</h2>
        <p className="mb-6 text-muted-foreground">Abrid cada diseño para aprobarlo o pedirnos cambios.</p>
        <DesignsSection weddingId={wedding.id} role="cliente" />
      </section>

      <section className="mt-14">
        <p className="eyebrow">Invitados</p>
        <h2 className="mt-1 mb-2 text-4xl">Seating plan</h2>
        <p className="mb-6 text-muted-foreground">Vuestra wedding planner y nuestro equipo mantienen el seating al día.</p>
        <SeatingSection weddingId={wedding.id} canEdit={false} showHistory={false} />
      </section>

      <section className="mt-14">
        <p className="eyebrow">Calendario</p>
        <h2 className="mt-1 mb-6 text-4xl">Fechas importantes</h2>
        <div className="rounded-2xl border bg-card p-6 shadow-soft">
          <TimelineSection weddingId={wedding.id} weddingDate={wedding.wedding_date} canEdit={false} />
        </div>
      </section>

      {wedding.moodboard.length > 0 && (
        <section className="mt-14 mb-8">
          <p className="eyebrow">Inspiración</p>
          <h2 className="mt-1 mb-6 text-4xl">Moodboard</h2>
          <Moodboard wedding={wedding} canEdit={false} />
        </section>
      )}
    </div>
  );
}
