import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Truck } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { logisticsQuery } from "@/lib/queries";
import { emailNotificationsSoon } from "@/lib/notify-emails";
import { formatDateTime } from "@/lib/rules";
import { Field } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { tr } from "@/lib/i18n";

type Form = { date: string; setup: string; pickup: string; address: string; notes: string };
const EMPTY: Form = { date: "", setup: "", pickup: "", address: "", notes: "" };

/** Transport and set-up details of a wedding, filled in by its planner or the team. */
export function LogisticsCard({ weddingId }: { weddingId: string }) {
  const qc = useQueryClient();
  const { data, isPending } = useQuery(logisticsQuery(weddingId));
  const [form, setForm] = useState<Form>(EMPTY);
  const saved: Form = data
    ? {
        date: data.setup_date ?? "",
        setup: (data.setup_time ?? "").slice(0, 5),
        pickup: (data.pickup_time ?? "").slice(0, 5),
        address: data.address ?? "",
        notes: data.notes ?? "",
      }
    : EMPTY;
  const savedKey = JSON.stringify(saved);
  useEffect(() => setForm(JSON.parse(savedKey) as Form), [savedKey]);

  const save = useMutation({
    mutationFn: async (f: Form) => {
      const { error } = await supabase.from("wedding_logistics").upsert({
        wedding_id: weddingId,
        setup_date: f.date || null,
        setup_time: f.setup || null,
        pickup_time: f.pickup || null,
        address: f.address.trim() || null,
        notes: f.notes.trim() || null,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success(tr("Transporte y montaje guardados."));
      emailNotificationsSoon();
      void qc.invalidateQueries({ queryKey: ["weddings", weddingId, "logistics"] });
    },
    onError: () => toast.error(tr("No se ha podido guardar.")),
  });
  const changed = JSON.stringify(form) !== savedKey;

  return (
    <section className="rounded-xl border bg-card p-5 shadow-soft" data-testid="logistics">
      <h2 className="mb-1 flex items-center gap-2 text-2xl">
        <Truck className="size-5 text-gold-deep" /> {tr("Transporte y montaje")}
      </h2>
      <p className="mb-4 text-sm text-muted-foreground">
        {tr("Datos para el día del montaje. Los ven el equipo de Momento280 y la planner.")}
      </p>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={tr("Día de montaje")}>
          <Input
            aria-label={tr("Día de montaje")}
            type="date"
            value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })}
          />
        </Field>
        <Field label={tr("Hora de montaje en la finca")}>
          <Input
            aria-label={tr("Hora de montaje en la finca")}
            type="time"
            value={form.setup}
            onChange={(e) => setForm({ ...form, setup: e.target.value })}
          />
        </Field>
        <Field label={tr("Hora de recogida del material")}>
          <Input
            aria-label={tr("Hora de recogida del material")}
            type="time"
            value={form.pickup}
            onChange={(e) => setForm({ ...form, pickup: e.target.value })}
          />
        </Field>
        <Field label={tr("Dirección exacta del montaje")} className="sm:col-span-3">
          <Input
            aria-label={tr("Dirección exacta del montaje")}
            placeholder={tr("Solo si es diferente a la finca principal")}
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
        </Field>
        <Field label={tr("Notas de acceso o logística")} className="sm:col-span-3">
          <Textarea
            aria-label={tr("Notas de acceso o logística")}
            rows={3}
            placeholder={tr("Entrar por la puerta trasera, parking en zona X…")}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </Field>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {data
            ? tr("Última actualización: {0}", { 0: formatDateTime(data.updated_at) })
            : tr("Todavía sin rellenar.")}
        </p>
        <Button
          disabled={isPending || !changed || save.isPending}
          onClick={() => save.mutate(form)}
        >
          {tr("Guardar transporte y montaje")}
        </Button>
      </div>
    </section>
  );
}
