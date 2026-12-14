import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertCircle, CalendarHeart, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useBudgetEmail } from "@/hooks/use-budget-email";
import { leadsQuery, usersQuery, type Lead } from "@/lib/queries";
import { LEAD_SOURCES, LEAD_STATUSES, labelOf } from "@/lib/labels";
import { daysWithoutActivity, formatShortDate, isStaleLead } from "@/lib/rules";
import { deleteDemoLeads, deleteLeads } from "@/lib/leads";
import { uploadImage } from "@/lib/media";
import { Field, FileButton, PageHeader, Pill, SimpleSelect } from "@/components/bits";
import { Kanban } from "@/components/kanban";
import { LeadForm, leadToValues, valuesToRow } from "@/components/lead-form";
import { RouteError, RouteNotFound } from "@/components/route-states";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
import { Textarea } from "@/components/ui/textarea";
import { tr } from "@/lib/i18n";

const searchSchema = z.object({
  canal: z.string().optional(),
  planner: z.string().optional(),
  desde: z.string().optional(),
  hasta: z.string().optional(),
});

export const Route = createFileRoute("/_authenticated/_admin/leads/")({
  validateSearch: searchSchema,
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(leadsQuery),
      context.queryClient.ensureQueryData(usersQuery),
    ]),
  head: () => ({
    meta: [
      { title: "Leads · Momento280" },
      { name: "description", content: tr("Pipeline de leads de Momento280.") },
    ],
  }),
  component: LeadsPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function LeadsPage() {
  const { data: leads } = useSuspenseQuery(leadsQuery);
  const { data: users } = useSuspenseQuery(usersQuery);
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const qc = useQueryClient();
  const planners = users.filter((u) => u.role === "planner");
  const [creating, setCreating] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [discard, setDiscard] = useState<{ id: string; reason: string } | null>(null);
  const [removing, setRemoving] = useState<Lead | "demo" | null>(null);
  const demoLeads = leads.filter((l) => l.is_demo);

  const filtered = leads.filter((l) => {
    if (search.canal && l.source !== search.canal) return false;
    if (search.planner && l.planner_id !== search.planner) return false;
    if (search.desde && (!l.wedding_date || l.wedding_date < search.desde)) return false;
    if (search.hasta && (!l.wedding_date || l.wedding_date > search.hasta)) return false;
    return true;
  });

  const budgetEmail = useBudgetEmail();
  const move = useMutation({
    mutationFn: async (p: { id: string; status: string; reason?: string }) => {
      const { error } = await supabase
        .from("leads")
        .update({
          status: p.status,
          ...(p.reason !== undefined ? { discard_reason: p.reason || null } : {}),
        })
        .eq("id", p.id);
      if (error) throw new Error(error.message);
    },
    onMutate: async (p) => {
      await qc.cancelQueries({ queryKey: ["leads"] });
      qc.setQueryData(leadsQuery.queryKey, (old) =>
        old?.map((l) => (l.id === p.id ? { ...l, status: p.status } : l)),
      );
    },
    onSuccess: (_data, p) => {
      if (p.status === "presupuesto_enviado") budgetEmail.mutate(p.id);
    },
    onError: () => toast.error(tr("No se ha podido mover el lead.")),
    onSettled: () => qc.invalidateQueries({ queryKey: ["leads"] }),
  });

  const create = useMutation({
    mutationFn: async (row: ReturnType<typeof valuesToRow>) => {
      const id = crypto.randomUUID();
      const images = await Promise.all(files.map((f) => uploadImage(`leads/${id}`, f)));
      const { error } = await supabase.from("leads").insert({ ...row, id, images });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success(tr("Lead creado."));
      setCreating(false);
      setFiles([]);
      void qc.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: () => toast.error(tr("No se ha podido crear el lead.")),
  });

  const remove = useMutation({
    mutationFn: async (target: Lead | "demo") => {
      if (target === "demo") return deleteDemoLeads();
      await deleteLeads([target.id]);
      return 1;
    },
    onSuccess: (count, target) =>
      toast.success(
        target === "demo"
          ? tr("Datos de prueba eliminados ({0}).", { 0: count })
          : tr("Lead eliminado."),
      ),
    onError: () => toast.error(tr("No se ha podido eliminar.")),
    onSettled: () => qc.invalidateQueries({ queryKey: ["leads"] }),
  });

  function onMove(id: string, status: string) {
    const lead = leads.find((l) => l.id === id);
    if (!lead || lead.status === status) return;
    if (status === "descartado") setDiscard({ id, reason: lead.discard_reason ?? "" });
    else move.mutate({ id, status });
  }

  const setFilter = (key: "canal" | "planner" | "desde" | "hasta", value: string) =>
    navigate({
      to: ".",
      search: (prev) => ({ ...prev, [key]: value && value !== "todos" ? value : undefined }),
      replace: true,
    });

  return (
    <div>
      <PageHeader eyebrow={tr("Pipeline")} title={tr("Leads")}>
        {demoLeads.length > 0 && (
          <Button
            variant="outline"
            className="text-destructive hover:text-destructive"
            disabled={remove.isPending}
            onClick={() => setRemoving("demo")}
          >
            <Trash2 /> {tr("Eliminar datos de prueba")}
          </Button>
        )}
        <Button variant="gold" onClick={() => setCreating(true)}>
          <Plus /> {tr("Nuevo lead")}
        </Button>
      </PageHeader>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Field label={tr("Canal")}>
          <SimpleSelect
            label={tr("Filtrar por canal")}
            value={search.canal ?? "todos"}
            onChange={(v) => setFilter("canal", v)}
            options={[{ value: "todos", label: tr("Todos los canales") }, ...LEAD_SOURCES]}
          />
        </Field>
        <Field label={tr("Planner")}>
          <SimpleSelect
            label={tr("Filtrar por planner")}
            value={search.planner ?? "todos"}
            onChange={(v) => setFilter("planner", v)}
            options={[
              { value: "todos", label: tr("Todas las planners") },
              ...planners.map((p) => ({ value: p.id, label: p.full_name })),
            ]}
          />
        </Field>
        <Field label={tr("Boda desde")}>
          <Input
            aria-label={tr("Boda desde")}
            type="date"
            value={search.desde ?? ""}
            onChange={(e) => setFilter("desde", e.target.value)}
          />
        </Field>
        <Field label={tr("Boda hasta")}>
          <Input
            aria-label={tr("Boda hasta")}
            type="date"
            value={search.hasta ?? ""}
            onChange={(e) => setFilter("hasta", e.target.value)}
          />
        </Field>
      </div>

      <Kanban
        columns={LEAD_STATUSES}
        items={filtered}
        getId={(l) => l.id}
        getStatus={(l) => l.status}
        onMove={onMove}
        renderCard={(l) => <LeadCard lead={l} onDelete={() => setRemoving(l)} />}
      />

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">{tr("Nuevo lead")}</DialogTitle>
            <DialogDescription>{tr("Registra un contacto entrante.")}</DialogDescription>
          </DialogHeader>
          <LeadForm
            initial={leadToValues(null)}
            planners={planners}
            onSubmit={(v) => create.mutate(valuesToRow(v))}
            footer={
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <FileButton
                    label={tr("Adjuntar imágenes")}
                    multiple
                    onFiles={(f) => setFiles((p) => [...p, ...f])}
                  />
                  {files.length > 0 && (
                    <span className="text-sm text-muted-foreground">
                      {files.length} {tr("imagen(es)")}
                    </span>
                  )}
                </div>
                <Button type="submit" disabled={create.isPending}>
                  {tr("Crear lead")}
                </Button>
              </div>
            }
          />
        </DialogContent>
      </Dialog>

      <AlertDialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-2xl">
              {removing === "demo"
                ? tr("Eliminar datos de prueba")
                : tr("Eliminar a {0}", { 0: removing?.contact_name ?? "" })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {removing === "demo"
                ? tr(
                    "Se eliminarán los {0} leads de prueba ({1}) con su historial. Esta acción no se puede deshacer.",
                    { 0: demoLeads.length, 1: demoLeads.map((l) => l.contact_name).join(", ") },
                  )
                : tr("¿Seguro que quieres eliminar este lead? Esta acción no se puede deshacer.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (removing) remove.mutate(removing);
              }}
            >
              {removing === "demo" ? tr("Eliminar datos de prueba") : tr("Eliminar")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={discard !== null} onOpenChange={(o) => !o && setDiscard(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">{tr("Descartar lead")}</DialogTitle>
            <DialogDescription>
              {tr("Anota el motivo para tenerlo de referencia.")}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            aria-label={tr("Motivo de descarte")}
            rows={3}
            value={discard?.reason ?? ""}
            onChange={(e) => setDiscard((d) => (d ? { ...d, reason: e.target.value } : d))}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDiscard(null)}>
              {tr("Cancelar")}
            </Button>
            <Button
              onClick={() => {
                if (discard)
                  move.mutate({ id: discard.id, status: "descartado", reason: discard.reason });
                setDiscard(null);
              }}
            >
              {tr("Descartar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function LeadCard({ lead, onDelete }: { lead: Lead; onDelete: () => void }) {
  return (
    <div className="relative">
      <LeadCardLink lead={lead} />
      <button
        type="button"
        aria-label={tr("Eliminar a {0}", { 0: lead.contact_name })}
        title={tr("Eliminar")}
        onClick={onDelete}
        className="absolute top-2 right-2 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
      >
        <Trash2 className="size-4" />
      </button>
    </div>
  );
}

function LeadCardLink({ lead }: { lead: Lead }) {
  const days = daysWithoutActivity(lead);
  const stale = isStaleLead(lead);
  return (
    <Link
      to="/leads/$leadId"
      params={{ leadId: lead.id }}
      draggable={false}
      className="block rounded-lg border bg-card p-3 shadow-soft transition-colors hover:border-gold"
    >
      <p className="truncate pr-8 font-medium">{lead.contact_name}</p>
      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
        <CalendarHeart className="size-3.5 shrink-0" /> {formatShortDate(lead.wedding_date)}
      </p>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <Pill>{labelOf(LEAD_SOURCES, lead.source)}</Pill>
        {lead.is_demo && <Pill tone="gold">{tr("Prueba")}</Pill>}
        {stale ? (
          <Pill tone="red">
            <AlertCircle className="size-3" /> {days} {tr("días sin actividad")}
          </Pill>
        ) : (
          <span className="text-xs text-muted-foreground">
            {days === 0
              ? tr("Actividad hoy")
              : tr("{0} {1} sin actividad", { 0: days, 1: days === 1 ? tr("día") : tr("días") })}
          </span>
        )}
      </div>
    </Link>
  );
}
