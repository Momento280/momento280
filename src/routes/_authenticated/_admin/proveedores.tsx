import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Mail, Phone, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { suppliersQuery } from "@/lib/queries";
import { SUPPLIER_TYPES, labelOf } from "@/lib/labels";
import { EmptyState, Field, PageHeader, Pill, SimpleSelect } from "@/components/bits";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { tr } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/_admin/proveedores")({
  loader: ({ context }) => context.queryClient.ensureQueryData(suppliersQuery),
  head: () => ({
    meta: [
      { title: "Proveedores · Momento280" },
      { name: "description", content: tr("Proveedores de Momento280.") },
    ],
  }),
  component: SuppliersPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

type Draft = { id: string | null; name: string; type: string; phone: string; email: string };

function SuppliersPage() {
  const { data: suppliers } = useSuspenseQuery(suppliersQuery);
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Draft | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["suppliers"] });

  const save = useMutation({
    mutationFn: async (d: Draft) => {
      const row = {
        name: d.name.trim(),
        type: d.type,
        phone: d.phone.trim() || null,
        email: d.email.trim() || null,
      };
      const res = d.id
        ? await supabase.from("suppliers").update(row).eq("id", d.id)
        : await supabase.from("suppliers").insert(row);
      if (res.error) throw new Error(res.error.message);
    },
    onSuccess: () => {
      toast.success(tr("Proveedor guardado."));
      setDraft(null);
      void refresh();
    },
    onError: () => toast.error(tr("No se ha podido guardar.")),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("suppliers").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      setDraft(null);
      void refresh();
    },
    onError: () => toast.error(tr("No se ha podido eliminar.")),
  });

  return (
    <div>
      <PageHeader eyebrow={tr("Producción")} title={tr("Proveedores")}>
        <Button
          variant="gold"
          onClick={() =>
            setDraft({ id: null, name: "", type: "metacrilato", phone: "", email: "" })
          }
        >
          <Plus /> {tr("Nuevo proveedor")}
        </Button>
      </PageHeader>
      {suppliers.length === 0 ? (
        <EmptyState
          title={tr("Sin proveedores")}
          hint={tr("Añade vuestros proveedores habituales.")}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {suppliers.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() =>
                setDraft({
                  id: s.id,
                  name: s.name,
                  type: s.type,
                  phone: s.phone ?? "",
                  email: s.email ?? "",
                })
              }
              className="rounded-xl border bg-card p-5 text-left shadow-soft transition-colors hover:border-gold"
            >
              <Pill tone="gold">{labelOf(SUPPLIER_TYPES, s.type)}</Pill>
              <h2 className="mt-2 text-2xl">{s.name}</h2>
              {s.phone && (
                <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                  <Phone className="size-3.5" /> {s.phone}
                </p>
              )}
              {s.email && (
                <p className="mt-1 flex items-center gap-2 truncate text-sm text-muted-foreground">
                  <Mail className="size-3.5 shrink-0" /> {s.email}
                </p>
              )}
            </button>
          ))}
        </div>
      )}
      <Dialog open={draft !== null} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {draft?.id ? tr("Editar proveedor") : tr("Nuevo proveedor")}
            </DialogTitle>
            <DialogDescription>{tr("Después podrás asignarlo a cada boda.")}</DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={tr("Nombre")}>
                <Input
                  aria-label={tr("Nombre del proveedor")}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </Field>
              <Field label={tr("Tipo")}>
                <SimpleSelect
                  label={tr("Tipo de proveedor")}
                  value={draft.type}
                  onChange={(type) => setDraft({ ...draft, type })}
                  options={SUPPLIER_TYPES}
                />
              </Field>
              <Field label={tr("Teléfono")}>
                <Input
                  aria-label={tr("Teléfono")}
                  value={draft.phone}
                  onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                />
              </Field>
              <Field label={tr("Email")}>
                <Input
                  aria-label={tr("Email")}
                  type="email"
                  value={draft.email}
                  onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                />
              </Field>
            </div>
          )}
          <DialogFooter className="gap-2">
            {draft?.id && (
              <Button variant="outline" onClick={() => draft.id && remove.mutate(draft.id)}>
                <Trash2 /> {tr("Eliminar")}
              </Button>
            )}
            <Button
              disabled={!draft?.name.trim() || save.isPending}
              onClick={() => draft && save.mutate(draft)}
            >
              {tr("Guardar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
