import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/db";
import { costSettingsQuery } from "@/lib/queries";
import { PRODUCT_CATEGORIES } from "@/lib/labels";
import { HOUR_RATE, defaultWorkHours, formatEUR, workHoursCost } from "@/lib/rules";
import { Field, PageHeader } from "@/components/bits";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { tr } from "@/lib/i18n";
import { isDemo } from "@/lib/demo/mode";


export const Route = createFileRoute("/_authenticated/_admin/ajustes")({
  // The studio's settings are off limits in the demo.
  beforeLoad: () => {
    if (isDemo()) throw redirect({ to: "/inicio" });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(costSettingsQuery),
  head: () => ({
    meta: [
      { title: "Ajustes · Momento280" },
      {
        name: "description",
        content: tr("Tarifa por hora y horas de trabajo por defecto de cada tipo de pieza."),
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SettingsPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const num = (text: string) => Number(text.replace(",", "."));

function SettingsPage() {
  const qc = useQueryClient();
  const { data } = useSuspenseQuery(costSettingsQuery);
  const [rate, setRate] = useState(String(data?.hour_rate ?? HOUR_RATE));
  const [hours, setHours] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      PRODUCT_CATEGORIES.map((c) => [
        c.value,
        String(defaultWorkHours(c.value, data?.default_hours)),
      ]),
    ),
  );
  const rateOk = rate.trim() !== "" && num(rate) >= 0;
  const hoursOk = Object.values(hours).every((h) => h.trim() !== "" && num(h) >= 0);

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("cost_settings")
        .update({
          hour_rate: num(rate),
          default_hours: Object.fromEntries(Object.entries(hours).map(([k, v]) => [k, num(v)])),
          updated_at: new Date().toISOString(),
        })
        .eq("id", true);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success(tr("Ajustes guardados."));
      void qc.invalidateQueries({ queryKey: ["cost-settings"] });
    },
    onError: () => toast.error(tr("No se han podido guardar los ajustes.")),
  });

  return (
    <div className="max-w-2xl">
      <PageHeader eyebrow={tr("Estudio")} title={tr("Ajustes")} />
      <section className="rounded-xl border bg-card p-5 shadow-soft">
        <h2 className="mb-1 text-2xl">{tr("Horas de trabajo")}</h2>
        <p className="mb-5 text-sm text-muted-foreground">
          {tr(
            "Al añadir el primer coste de una línea del presupuesto se proponen estas horas según el tipo de pieza. Los costes ya guardados no cambian.",
          )}
        </p>
        <Field label={tr("Tarifa por hora (€)")} className="mb-5 max-w-40">
          <Input
            aria-label={tr("Tarifa por hora (€)")}
            type="number"
            min={0}
            step="0.5"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
          />
        </Field>
        <ul className="grid divide-y">
          {PRODUCT_CATEGORIES.map((c) => {
            const value = hours[c.value] ?? "0";
            return (
              <li
                key={c.value}
                className="grid grid-cols-[minmax(0,1fr)_6rem_6rem] items-center gap-3 py-2.5"
              >
                <span className="min-w-0 truncate">{c.label}</span>
                <Input
                  aria-label={tr("Horas por defecto de {0}", { 0: c.label })}
                  type="number"
                  min={0}
                  step="0.25"
                  value={value}
                  onChange={(e) => setHours({ ...hours, [c.value]: e.target.value })}
                />
                <span className="text-right text-sm text-muted-foreground">
                  {formatEUR(workHoursCost(num(value) || 0, num(rate) || 0))}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="mt-5 flex justify-end">
          <Button disabled={!rateOk || !hoursOk || save.isPending} onClick={() => save.mutate()}>
            {tr("Guardar ajustes")}
          </Button>
        </div>
      </section>
    </div>
  );
}
