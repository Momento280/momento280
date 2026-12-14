import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { suppliersQuery, weddingSuppliersQuery } from "@/lib/queries";
import { SUPPLIER_STATUSES, SUPPLIER_TYPES, labelOf } from "@/lib/labels";
import { EmptyState, SimpleSelect } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { tr } from "@/lib/i18n";

export function SuppliersTab({ weddingId }: { weddingId: string }) {
  const qc = useQueryClient();
  const { data: all = [] } = useQuery(suppliersQuery);
  const { data: assigned = [] } = useQuery(weddingSuppliersQuery(weddingId));
  const refresh = () => qc.invalidateQueries({ queryKey: ["weddings", weddingId, "suppliers"] });
  const fail = () => toast.error(tr("No se ha podido guardar."));

  const add = useMutation({
    mutationFn: async (supplier_id: string) => {
      const { error } = await supabase
        .from("wedding_suppliers")
        .insert({ wedding_id: weddingId, supplier_id });
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: fail,
  });
  const update = useMutation({
    mutationFn: async (p: { id: string; patch: { status?: string; notes?: string | null } }) => {
      const { error } = await supabase.from("wedding_suppliers").update(p.patch).eq("id", p.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("wedding_suppliers").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: fail,
  });

  const available = all.filter((s) => !assigned.some((a) => a.supplier_id === s.id));

  return (
    <div className="grid gap-4">
      {assigned.length === 0 ? (
        <EmptyState
          title={tr("Sin proveedores asignados")}
          hint={tr("Añade los proveedores que intervienen en esta boda.")}
        />
      ) : (
        <ul className="grid gap-2">
          {assigned.map((a) => {
            const s = all.find((x) => x.id === a.supplier_id);
            return (
              <li
                key={a.id}
                className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[minmax(0,14rem)_12rem_minmax(0,1fr)_auto] sm:items-center"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{s?.name ?? tr("Proveedor")}</p>
                  <p className="text-xs text-muted-foreground">
                    {labelOf(SUPPLIER_TYPES, s?.type)}
                    {s?.phone ? ` · ${s.phone}` : ""}
                  </p>
                </div>
                <SimpleSelect
                  label={tr("Estado de {0}", { 0: s?.name ?? "proveedor" })}
                  value={a.status}
                  onChange={(status) => update.mutate({ id: a.id, patch: { status } })}
                  options={SUPPLIER_STATUSES}
                />
                <Input
                  aria-label={tr("Notas")}
                  placeholder={tr("Notas")}
                  defaultValue={a.notes ?? ""}
                  onBlur={(e) =>
                    e.target.value !== (a.notes ?? "") &&
                    update.mutate({ id: a.id, patch: { notes: e.target.value || null } })
                  }
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={tr("Quitar {0}", { 0: s?.name ?? "proveedor" })}
                  onClick={() => remove.mutate(a.id)}
                >
                  <Trash2 />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {available.length > 0 && (
        <SimpleSelect
          label={tr("Asignar proveedor")}
          className="w-72"
          value=""
          placeholder={tr("Asignar proveedor…")}
          onChange={(id) => add.mutate(id)}
          options={available.map((s) => ({
            value: s.id,
            label: `${s.name} · ${labelOf(SUPPLIER_TYPES, s.type)}`,
          }))}
        />
      )}
    </div>
  );
}
