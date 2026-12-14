import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { budgetQuery, weddingsQuery } from "@/lib/queries";
import { isPdfPath } from "@/lib/media";
import { daysUntil, formatDate } from "@/lib/rules";
import { EmptyState, MediaImage } from "@/components/bits";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { BudgetTab } from "@/components/wedding/budget-tab";
import { UpcomingAppointments } from "@/components/wedding/upcoming-appointments";
import { DesignsSection } from "@/components/wedding/designs-section";
import { Moodboard } from "@/components/wedding/moodboard";
import { SeatingSection } from "@/components/wedding/seating-section";
import { StatusSteps } from "@/components/wedding/status-steps";
import { TimelineSection } from "@/components/wedding/timeline-section";
import { tr } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/mi-boda")({
  loader: ({ context }) => context.queryClient.ensureQueryData(weddingsQuery),
  head: () => ({
    meta: [
      { title: tr("Mi boda · Momento280") },
      { name: "description", content: tr("Todo sobre vuestra boda con Momento280.") },
    ],
  }),
  component: MyWedding,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function MyWedding() {
  const { data: weddings } = useSuspenseQuery(weddingsQuery);
  const wedding = weddings[0];
  // The budget only reaches the couple once it has been sent; a draft comes back empty.
  const { data: budget } = useQuery({ ...budgetQuery(wedding?.id ?? ""), enabled: !!wedding });
  if (!wedding) {
    return (
      <EmptyState
        title={tr("Vuestra boda aún no está disponible")}
        hint={tr("En cuanto el equipo la prepare, la veréis aquí.")}
      />
    );
  }
  const left = daysUntil(wedding.wedding_date);
  // A PDF in the moodboard cannot be the cover picture.
  const cover = wedding.moodboard.find((p) => !isPdfPath(p));
  const names = wedding.name.replace(/^Boda\s+/i, "");

  return (
    <div className="mx-auto max-w-5xl">
      <section className="relative -mx-4 -mt-6 overflow-hidden bg-primary text-primary-foreground sm:mx-0 sm:mt-0 sm:rounded-3xl">
        {wedding.couple_photo_path ? (
          <>
            <MediaImage
              path={wedding.couple_photo_path}
              alt={tr("Foto de {0}", { 0: wedding.name })}
              className="absolute inset-0 size-full"
            />
            <div
              aria-hidden
              className="absolute inset-0 bg-linear-to-t from-black/70 via-black/45 to-black/25"
            />
          </>
        ) : (
          cover && (
            <MediaImage path={cover} alt="" className="absolute inset-0 size-full opacity-40" />
          )
        )}
        <div className="relative px-6 py-16 text-center sm:py-24">
          <p className="text-xs tracking-[0.3em] text-gold uppercase">{tr("Vuestra boda")}</p>
          <h1 className="mt-4 text-5xl sm:text-7xl">{names}</h1>
          <p className="mt-4 font-display text-xl italic text-primary-foreground/85 sm:text-2xl">
            {formatDate(wedding.wedding_date)}
          </p>
          {left >= 0 && (
            <p className="mt-8 inline-flex items-baseline gap-2 rounded-full border border-gold/50 px-5 py-2 text-sm">
              <span className="font-display text-3xl text-gold">{left}</span>{" "}
              {tr("días para el gran día")}
            </p>
          )}
        </div>
      </section>

      <section className="mt-12">
        <p className="eyebrow">{tr("Cómo vamos")}</p>
        <h2 className="mt-1 mb-6 text-4xl">{tr("Estado general")}</h2>
        <div className="rounded-2xl border bg-card p-6 shadow-soft">
          <StatusSteps status={wedding.status} />
        </div>
      </section>

      <div className="mt-12 empty:hidden">
        <UpcomingAppointments weddingId={wedding.id} />
      </div>

      {budget?.budget && (
        <section className="mt-14">
          <p className="eyebrow">{tr("Vuestro pedido")}</p>
          <h2 className="mt-1 mb-6 text-4xl">{tr("Presupuesto")}</h2>
          <BudgetTab weddingId={wedding.id} wedding={wedding} canEdit={false} canStrike />
        </section>
      )}

      <section className="mt-14">
        <p className="eyebrow">{tr("Vuestras piezas")}</p>
        <h2 className="mt-1 mb-2 text-4xl">{tr("Diseños")}</h2>
        <p className="mb-6 text-muted-foreground">
          {tr("Abrid cada diseño para aprobarlo o pedirnos cambios.")}
        </p>
        <DesignsSection weddingId={wedding.id} role="cliente" />
      </section>

      <section className="mt-14">
        <p className="eyebrow">{tr("Invitados")}</p>
        <h2 className="mt-1 mb-2 text-4xl">{tr("Seating plan")}</h2>
        <p className="mb-6 text-muted-foreground">
          {tr(
            "Subid vuestra lista o añadid invitados uno a uno. Podéis cambiarla hasta 5 días antes de la boda.",
          )}
        </p>
        <SeatingSection
          weddingId={wedding.id}
          weddingDate={wedding.wedding_date}
          weddingName={wedding.name}
          role="cliente"
          showHistory={false}
        />
      </section>

      <section className="mt-14">
        <p className="eyebrow">{tr("Calendario")}</p>
        <h2 className="mt-1 mb-6 text-4xl">{tr("Fechas importantes")}</h2>
        <div className="rounded-2xl border bg-card p-6 shadow-soft">
          <TimelineSection
            weddingId={wedding.id}
            weddingDate={wedding.wedding_date}
            canEdit={false}
          />
        </div>
      </section>

      {wedding.moodboard.length > 0 && (
        <section className="mt-14 mb-8">
          <p className="eyebrow">{tr("Inspiración")}</p>
          <h2 className="mt-1 mb-6 text-4xl">{tr("Moodboard")}</h2>
          <Moodboard wedding={wedding} canEdit={false} />
        </section>
      )}
    </div>
  );
}
