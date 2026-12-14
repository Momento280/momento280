import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { marginsQuery, weddingsQuery, type Wedding } from "@/lib/queries";
import { PRODUCT_CATEGORIES, labelOf } from "@/lib/labels";
import { formatEUR, formatShortDate, marginOf, marginsByGroup, type Margin } from "@/lib/rules";
import { EmptyState, PageHeader } from "@/components/bits";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { MarginPill } from "@/components/wedding/margin-pill";
import { tr } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/_admin/rentabilidad")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(weddingsQuery),
      context.queryClient.ensureQueryData(marginsQuery),
    ]),
  head: () => ({
    meta: [
      { title: "Rentabilidad · Momento280" },
      {
        name: "description",
        content: tr("Márgenes de beneficio de las bodas y de cada tipo de producto."),
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ProfitabilityPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

type Ranked = { wedding: Wedding; margin: Margin };

function ProfitabilityPage() {
  const { data: weddings } = useSuspenseQuery(weddingsQuery);
  const { data } = useSuspenseQuery(marginsQuery);
  const year = new Date().getFullYear();

  const byWedding = marginsByGroup(data.items, data.costs, (i) => i.wedding_id);
  const ranked: Ranked[] = weddings
    .flatMap((wedding) => {
      const margin = byWedding.get(wedding.id);
      return margin ? [{ wedding, margin }] : [];
    })
    .sort((a, b) => b.margin.pct - a.margin.pct);
  const thisYear = ranked.filter((r) => r.wedding.wedding_date.startsWith(String(year)));
  const yearMargin =
    thisYear.length > 0
      ? marginOf(
          thisYear.reduce((sum, r) => sum + r.margin.pvp, 0),
          thisYear.reduce((sum, r) => sum + r.margin.cost, 0),
        )
      : null;

  const categoryOf = new Map(data.products.map((p) => [p.id, p.category]));
  const byCategory = [
    ...marginsByGroup(
      data.items,
      data.costs,
      (i) => i.category ?? (i.product_id ? (categoryOf.get(i.product_id) ?? "otros") : "otros"),
      { onlyItemsWithCosts: true },
    ),
  ].sort((a, b) => b[1].pct - a[1].pct);

  return (
    <div>
      <PageHeader eyebrow={tr("Interno")} title={tr("Rentabilidad")} />
      {ranked.length === 0 ? (
        <EmptyState
          title={tr("Todavía no hay costes registrados")}
          hint={tr(
            "Registra los costes de cada línea en la pestaña Costes de una boda y aquí verás los márgenes.",
          )}
        />
      ) : (
        <div className="grid gap-6">
          <section
            aria-label={tr("Margen medio {0}", { 0: year })}
            className="rounded-xl border bg-card p-5 shadow-soft"
          >
            <p className="eyebrow mb-2">
              {tr("Margen medio de las bodas de")} {year}
            </p>
            {yearMargin ? (
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <MarginPill margin={yearMargin} className="px-4 py-1.5 text-xl" />
                <p className="text-sm text-muted-foreground">
                  {formatEUR(yearMargin.margin)} {tr("de margen sobre")} {formatEUR(yearMargin.pvp)}{" "}
                  {tr("facturados ·")}{" "}
                  {thisYear.length === 1
                    ? tr("1 boda con costes")
                    : tr("{0} bodas con costes", { 0: thisYear.length })}
                </p>
              </div>
            ) : (
              <p className="text-muted-foreground">
                {tr("Ninguna boda de")} {year} {tr("tiene costes registrados todavía.")}
              </p>
            )}
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Ranking title={tr("Bodas más rentables")} rows={ranked.slice(0, 3)} />
            <Ranking title={tr("Bodas menos rentables")} rows={[...ranked].reverse().slice(0, 3)} />
          </div>

          <section
            aria-label={tr("Margen por tipo de producto")}
            className="rounded-xl border bg-card p-5 shadow-soft"
          >
            <h2 className="mb-1 text-2xl">{tr("Margen medio por tipo de producto")}</h2>
            <p className="mb-4 text-sm text-muted-foreground">
              {tr("Solo cuentan las líneas de presupuesto que tienen costes registrados.")}
            </p>
            <ul className="grid gap-2">
              {byCategory.map(([category, margin]) => (
                <li
                  key={category}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg bg-secondary/50 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{labelOf(PRODUCT_CATEGORIES, category)}</p>
                    <p className="text-sm text-muted-foreground">
                      {tr("PVP")} {formatEUR(margin.pvp)} {tr("· Coste")} {formatEUR(margin.cost)}
                    </p>
                  </div>
                  <MarginPill margin={margin} />
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}

function Ranking({ title, rows }: { title: string; rows: Ranked[] }) {
  return (
    <section aria-label={title} className="rounded-xl border bg-card p-5 shadow-soft">
      <h2 className="mb-4 text-2xl">{title}</h2>
      <ol className="grid gap-2">
        {rows.map(({ wedding, margin }) => (
          <li key={wedding.id}>
            <Link
              to="/bodas/$bodaId"
              params={{ bodaId: wedding.id }}
              search={{ tab: "costes" }}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg bg-secondary/50 px-4 py-3 transition-colors hover:bg-secondary"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{wedding.name}</p>
                <p className="text-sm text-muted-foreground">
                  {formatShortDate(wedding.wedding_date)} · {formatEUR(margin.margin)}{" "}
                  {tr("de margen")}
                </p>
              </div>
              <MarginPill margin={margin} />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
