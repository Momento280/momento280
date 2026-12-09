import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Plus, Search } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { marginsQuery, usersQuery, weddingsQuery } from "@/lib/queries";
import { marginsByGroup } from "@/lib/rules";
import { WEDDING_STATUSES } from "@/lib/labels";
import { Field, PageHeader, SimpleSelect } from "@/components/bits";
import { Kanban } from "@/components/kanban";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { WeddingCard } from "@/components/wedding/wedding-card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const searchSchema = z.object({
  q: z.string().optional(),
  planner: z.string().optional(),
  estado: z.string().optional(),
  desde: z.string().optional(),
  hasta: z.string().optional(),
});

export const Route = createFileRoute("/_authenticated/_admin/bodas/")({
  validateSearch: searchSchema,
  loader: ({ context }) =>
    Promise.all([context.queryClient.ensureQueryData(weddingsQuery), context.queryClient.ensureQueryData(usersQuery)]),
  head: () => ({ meta: [{ title: "Bodas · Momento280" }, { name: "description", content: "Todas las bodas de Momento280 por estado." }] }),
  component: WeddingsPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function WeddingsPage() {
  const { data: weddings } = useSuspenseQuery(weddingsQuery);
  const { data: users } = useSuspenseQuery(usersQuery);
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const go = useNavigate();
  const qc = useQueryClient();
  const planners = users.filter((u) => u.role === "planner");
  const { data: marginData } = useQuery(marginsQuery);
  const margins = marginData ? marginsByGroup(marginData.items, marginData.costs, (i) => i.wedding_id) : undefined;
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: "", date: "", guests: "", planner: "none" });

  const q = (search.q ?? "").trim().toLowerCase();
  const filtered = weddings.filter((w) => {
    if (q && !w.name.toLowerCase().includes(q)) return false;
    if (search.planner && w.planner_id !== search.planner) return false;
    if (search.estado && w.status !== search.estado) return false;
    if (search.desde && w.wedding_date < search.desde) return false;
    if (search.hasta && w.wedding_date > search.hasta) return false;
    return true;
  });

  const move = useMutation({
    mutationFn: async (p: { id: string; status: string }) => {
      const { error } = await supabase.from("weddings").update({ status: p.status }).eq("id", p.id);
      if (error) throw new Error(error.message);
    },
    onMutate: async (p) => {
      await qc.cancelQueries({ queryKey: ["weddings"] });
      qc.setQueryData(weddingsQuery.queryKey, (old) => old?.map((w) => (w.id === p.id ? { ...w, status: p.status } : w)));
    },
    onError: () => toast.error("No se ha podido mover la boda."),
    onSettled: () => qc.invalidateQueries({ queryKey: ["weddings"] }),
  });

  const create = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase
        .from("weddings")
        .insert({ name: form.name.trim(), wedding_date: form.date, guests: form.guests ? Number(form.guests) : null, planner_id: form.planner === "none" ? null : form.planner })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      return data.id;
    },
    onSuccess: (id) => {
      void qc.invalidateQueries({ queryKey: ["weddings"] });
      void go({ to: "/bodas/$bodaId", params: { bodaId: id } });
    },
    onError: () => toast.error("No se ha podido crear la boda."),
  });

  const setFilter = (key: keyof z.infer<typeof searchSchema>, value: string) =>
    navigate({ to: ".", search: (prev) => ({ ...prev, [key]: value && value !== "todos" ? value : undefined }), replace: true });

  return (
    <div>
      <PageHeader eyebrow="Proyectos" title="Bodas">
        <Button variant="gold" onClick={() => setCreating(true)}>
          <Plus /> Nueva boda
        </Button>
      </PageHeader>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Field label="Buscar" className="col-span-2 lg:col-span-1">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input aria-label="Buscar boda" className="pl-8" placeholder="Nombre de la boda" value={search.q ?? ""} onChange={(e) => setFilter("q", e.target.value)} />
          </div>
        </Field>
        <Field label="Planner">
          <SimpleSelect label="Filtrar por planner" value={search.planner ?? "todos"} onChange={(v) => setFilter("planner", v)} options={[{ value: "todos", label: "Todas" }, ...planners.map((p) => ({ value: p.id, label: p.full_name }))]} />
        </Field>
        <Field label="Estado">
          <SimpleSelect label="Filtrar por estado" value={search.estado ?? "todos"} onChange={(v) => setFilter("estado", v)} options={[{ value: "todos", label: "Todos" }, ...WEDDING_STATUSES]} />
        </Field>
        <Field label="Desde">
          <Input aria-label="Fecha desde" type="date" value={search.desde ?? ""} onChange={(e) => setFilter("desde", e.target.value)} />
        </Field>
        <Field label="Hasta">
          <Input aria-label="Fecha hasta" type="date" value={search.hasta ?? ""} onChange={(e) => setFilter("hasta", e.target.value)} />
        </Field>
      </div>

      <Kanban
        columns={WEDDING_STATUSES}
        items={filtered}
        getId={(w) => w.id}
        getStatus={(w) => w.status}
        onMove={(id, status) => {
          const w = weddings.find((x) => x.id === id);
          if (w && w.status !== status) move.mutate({ id, status });
        }}
        renderCard={(w) => <WeddingCard wedding={w} plannerName={planners.find((p) => p.id === w.planner_id)?.full_name} margin={margins ? (margins.get(w.id) ?? null) : undefined} />}
      />

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Nueva boda</DialogTitle>
            <DialogDescription>Los hitos automáticos se crean a partir de la fecha.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre de la boda" className="sm:col-span-2">
              <Input aria-label="Nombre de la boda" placeholder="Boda Laura & Marc" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Fecha">
              <Input aria-label="Fecha de la boda" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </Field>
            <Field label="Invitados">
              <Input aria-label="Invitados" type="number" min={0} value={form.guests} onChange={(e) => setForm({ ...form, guests: e.target.value })} />
            </Field>
            <Field label="Wedding planner" className="sm:col-span-2">
              <SimpleSelect label="Wedding planner" value={form.planner} onChange={(planner) => setForm({ ...form, planner })} options={[{ value: "none", label: "Sin planner" }, ...planners.map((p) => ({ value: p.id, label: p.full_name }))]} />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="gold" disabled={!form.name.trim() || !form.date || create.isPending} onClick={() => create.mutate()}>
              Crear boda
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
