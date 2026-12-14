import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Download, FileUp, Heart, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { productsQuery, prospectQuery, usersQuery, type Prospect } from "@/lib/queries";
import { PROSPECT_SOURCES, PROSPECT_STATUSES, labelOf } from "@/lib/labels";
import { budgetPdfName, downloadBudgetPdf } from "@/lib/budget-pdf";
import { budgetTotal, daysSince, formatEUR, formatShortDate, prospectNeedsFollowup } from "@/lib/rules";
import { BudgetLines, type BudgetLinePatch } from "@/components/budget-lines";
import { EmptyState, Field, Pill, SimpleSelect } from "@/components/bits";
import { ImportBudgetDialog } from "@/components/wedding/budget-import";
import { CostsPanel } from "@/components/wedding/costs-tab";
import { prospectTone } from "@/components/prospect-bits";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/_admin/prospeccion/$prospectId")({
  loader: async ({ context, params }) => {
    const [data] = await Promise.all([context.queryClient.ensureQueryData(prospectQuery(params.prospectId)), context.queryClient.ensureQueryData(usersQuery)]);
    if (!data) throw notFound();
  },
  head: () => ({ meta: [{ title: "Prospecto · Momento280" }, { name: "robots", content: "noindex" }] }),
  component: ProspectPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const NONE = "none";

function ProspectPage() {
  const { prospectId } = Route.useParams();
  const { data } = useSuspenseQuery(prospectQuery(prospectId));
  if (!data) return <RouteNotFound />;
  return <ProspectView key={data.prospect.id} prospect={data.prospect} items={data.items} costs={data.costs} />;
}

type ProspectData = NonNullable<Awaited<ReturnType<NonNullable<ReturnType<typeof prospectQuery>["queryFn"]>>>>;
type Item = ProspectData["items"][number];

function ProspectView({ prospect, items, costs }: { prospect: Prospect; items: Item[]; costs: ProspectData["costs"] }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: users } = useSuspenseQuery(usersQuery);
  const { data: products = [] } = useQuery(productsQuery);
  const team = users.filter((u) => u.role === "admin");
  const refresh = () => qc.invalidateQueries({ queryKey: ["prospects"] });
  const fail = () => toast.error("No se ha podido guardar.");
  const [converting, setConverting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [form, setForm] = useState({
    name: prospect.contact_name,
    email: prospect.contact_email ?? "",
    phone: prospect.contact_phone ?? "",
    date: prospect.wedding_date ?? "",
    venue: prospect.venue ?? "",
    guests: prospect.guests != null ? String(prospect.guests) : "",
    source: prospect.source,
    assigned: prospect.assigned_to ?? NONE,
    notes: prospect.notes,
  });
  const dirty =
    form.name !== prospect.contact_name ||
    form.email !== (prospect.contact_email ?? "") ||
    form.phone !== (prospect.contact_phone ?? "") ||
    form.date !== (prospect.wedding_date ?? "") ||
    form.venue !== (prospect.venue ?? "") ||
    form.guests !== (prospect.guests != null ? String(prospect.guests) : "") ||
    form.source !== prospect.source ||
    form.assigned !== (prospect.assigned_to ?? NONE) ||
    form.notes !== prospect.notes;

  const update = useMutation({
    mutationFn: async (patch: Partial<Prospect>) => {
      const { error } = await supabase.from("prospects").update(patch).eq("id", prospect.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: fail,
  });
  const saveDetails = () =>
    update.mutate(
      {
        contact_name: form.name.trim(),
        contact_email: form.email.trim() || null,
        contact_phone: form.phone.trim() || null,
        wedding_date: form.date || null,
        venue: form.venue.trim() || null,
        guests: form.guests ? Number(form.guests) : null,
        source: form.source,
        assigned_to: form.assigned === NONE ? null : form.assigned,
        notes: form.notes,
      },
      { onSuccess: () => toast.success("Datos guardados.") },
    );

  const addItem = useMutation({
    mutationFn: async (row: { name: string; description: string | null; unit_price: number; category: string | null }) => {
      const { error } = await supabase.from("prospect_budget_items").insert({ ...row, prospect_id: prospect.id, quantity: 1 });
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: fail,
  });
  const updateItem = useMutation({
    mutationFn: async (p: { id: string; patch: BudgetLinePatch }) => {
      const { error } = await supabase.from("prospect_budget_items").update(p.patch).eq("id", p.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: fail,
  });
  const removeItem = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("prospect_budget_items").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: fail,
  });
  const reorder = useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await supabase.rpc("reorder_prospect_items", { _prospect_id: prospect.id, _ids: ids });
      if (error) throw new Error(error.message);
    },
    onError: () => toast.error("No se ha podido guardar el orden."),
    onSettled: refresh,
  });
  const pdf = useMutation({
    mutationFn: () => downloadBudgetPdf({ title: prospect.contact_name, date: prospect.wedding_date, items, withVat: false, filename: budgetPdfName(prospect.contact_name) }),
    onError: () => toast.error("No se ha podido generar el PDF."),
  });
  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("prospects").delete().eq("id", prospect.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      void navigate({ to: "/prospeccion" });
      void refresh();
    },
    onError: () => toast.error("No se ha podido eliminar el prospecto."),
  });

  return (
    <div>
      <Link to="/prospeccion" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Prospección
      </Link>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow mb-1">Prospecto · {labelOf(PROSPECT_SOURCES, prospect.source)}</p>
          <h1 className="text-4xl break-words sm:text-5xl">{prospect.contact_name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Pill tone={prospectTone(prospect.status)}>{labelOf(PROSPECT_STATUSES, prospect.status)}</Pill>
            <span>desde hace {daysSince(prospect.status_changed_at)} días</span>
            {prospectNeedsFollowup(prospect) && <Pill tone="red">Toca hacer seguimiento</Pill>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SimpleSelect label="Estado del prospecto" className="w-52" value={prospect.status} onChange={(status) => update.mutate({ status })} options={PROSPECT_STATUSES} />
          {prospect.wedding_id ? (
            <Button asChild variant="gold">
              <Link to="/bodas/$bodaId" params={{ bodaId: prospect.wedding_id }}>
                <Heart /> Ver la boda
              </Link>
            </Button>
          ) : (
            <Button variant="gold" onClick={() => setConverting(true)}>
              <Heart /> Convertir en boda
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6">
        <section aria-label="Datos de contacto" className="grid content-start gap-4 rounded-xl border bg-card p-5 shadow-soft">
          <h2 className="text-2xl">Contacto y notas</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Nombre" className="sm:col-span-2">
              <Input aria-label="Nombre del contacto" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Email">
              <Input aria-label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
            <Field label="Teléfono">
              <Input aria-label="Teléfono" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label="Fecha de la boda">
              <Input aria-label="Fecha de la boda" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </Field>
            <Field label="Invitados">
              <Input aria-label="Invitados" type="number" min={0} value={form.guests} onChange={(e) => setForm({ ...form, guests: e.target.value })} />
            </Field>
            <Field label="Lugar" className="sm:col-span-2">
              <Input aria-label="Lugar" value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} />
            </Field>
            <Field label="Origen">
              <SimpleSelect label="Origen" value={form.source} onChange={(source) => setForm({ ...form, source })} options={PROSPECT_SOURCES} />
            </Field>
            <Field label="Responsable">
              <SimpleSelect label="Responsable" value={form.assigned} onChange={(assigned) => setForm({ ...form, assigned })} options={[{ value: NONE, label: "Sin asignar" }, ...team.map((u) => ({ value: u.id, label: u.full_name }))]} />
            </Field>
            <Field label="Notas" className="sm:col-span-2 lg:col-span-4">
              <Textarea aria-label="Notas" rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button disabled={!dirty || !form.name.trim() || update.isPending} onClick={saveDetails}>
              Guardar datos
            </Button>
            <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setDeleting(true)}>
              <Trash2 /> Eliminar prospecto
            </Button>
          </div>
        </section>

        <section aria-label="Presupuesto" className="grid content-start gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 shadow-soft">
            <div>
              <h2 className="text-2xl">Presupuesto</h2>
              <p className="text-sm text-muted-foreground">Importes sin IVA</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-display text-3xl" data-testid="prospect-total">
                {formatEUR(budgetTotal(items))}
              </span>
              <Button variant="outline" onClick={() => setImporting(true)}>
                <FileUp /> Importar presupuesto
              </Button>
              <Button variant="outline" disabled={items.length === 0 || pdf.isPending} onClick={() => pdf.mutate()}>
                <Download /> Descargar PDF
              </Button>
            </div>
          </div>
          {items.length === 0 ? (
            <EmptyState title="Presupuesto vacío" hint="Añade productos del catálogo, una línea libre o importa un presupuesto hecho fuera." />
          ) : (
            <BudgetLines items={items} editable onUpdate={(id, patch) => updateItem.mutate({ id, patch })} onRemove={(id) => removeItem.mutate(id)} onReorder={(ids) => reorder.mutate(ids)} />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <SimpleSelect
              label="Añadir del catálogo"
              className="w-64"
              value=""
              placeholder="Añadir del catálogo…"
              onChange={(id) => {
                const p = products.find((x) => x.id === id);
                if (p) addItem.mutate({ name: p.name, description: p.description, unit_price: p.base_price, category: p.category });
              }}
              options={products.map((p) => ({ value: p.id, label: `${p.name} · ${formatEUR(p.base_price)}` }))}
            />
            <Button variant="outline" onClick={() => addItem.mutate({ name: "Nuevo concepto", description: null, unit_price: 0, category: null })}>
              <Plus /> Línea libre
            </Button>
          </div>
        </section>

        <section aria-label="Costes y margen" className="grid content-start gap-4">
          <h2 className="text-2xl">Costes y margen</h2>
          <CostsPanel
            items={items}
            costs={costs.map((c) => ({ ...c, item_id: c.prospect_item_id }))}
            table="prospect_item_costs"
            emptyHint="Añade primero las líneas del presupuesto; después podrás registrar lo que cuesta cada una."
            onChanged={refresh}
          />
        </section>
      </div>

      <ImportBudgetDialog target={{ prospectId: prospect.id }} existingLines={items.length} open={importing} onOpenChange={setImporting} onDone={() => void refresh()} />
      {converting && <ConvertDialog prospect={prospect} lines={items.length} onClose={() => setConverting(false)} />}

      <AlertDialog open={deleting} onOpenChange={setDeleting}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar a {prospect.contact_name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Se borrará el prospecto con su presupuesto. {prospect.wedding_id ? "La boda creada a partir de él no se toca." : "No se puede deshacer."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => remove.mutate()}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ConvertDialog({ prospect, lines, onClose }: { prospect: Prospect; lines: number; onClose: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState(`Boda ${prospect.contact_name}`);
  const [date, setDate] = useState(prospect.wedding_date ?? "");
  const [guests, setGuests] = useState(prospect.guests != null ? String(prospect.guests) : "");
  const convert = useMutation({
    mutationFn: async () => {
      // The database accepts an unknown guest count; the generated type does not say so.
      const { data, error } = await supabase.rpc("convert_prospect_to_wedding", { _prospect_id: prospect.id, _name: name.trim(), _wedding_date: date, _guests: (guests ? Number(guests) : null) as number });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: (id) => {
      toast.success("Boda creada con el presupuesto del prospecto.");
      void qc.invalidateQueries();
      void navigate({ to: "/bodas/$bodaId", params: { bodaId: id } });
    },
    onError: () => toast.error("No se ha podido crear la boda."),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Convertir en boda</DialogTitle>
          <DialogDescription>
            Se crea una boda nueva con {lines === 1 ? "la línea" : `las ${lines} líneas`} del presupuesto y sus costes. El prospecto pasa a «Aceptado» y queda enlazado a la boda.
            {prospect.wedding_date ? ` Fecha prevista: ${formatShortDate(prospect.wedding_date)}.` : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre de la boda" className="sm:col-span-2">
            <Input aria-label="Nombre de la boda" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Fecha">
            <Input aria-label="Fecha de la boda" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Invitados">
            <Input aria-label="Invitados" type="number" min={0} value={guests} onChange={(e) => setGuests(e.target.value)} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="gold" disabled={!name.trim() || !date || convert.isPending} onClick={() => convert.mutate()}>
            Crear boda
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
