import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { formatDistanceToNow } from "date-fns";
import {
  ArrowLeft,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileUp,
  Heart,
  Mail,
  Plus,
  Send,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/db";
import { productsQuery, prospectQuery, usersQuery, type Prospect } from "@/lib/queries";
import { PROSPECT_SOURCES, PROSPECT_STATUSES, labelOf } from "@/lib/labels";
import { budgetPdfName, downloadBudgetPdf } from "@/lib/budget-pdf";
import { sendProspectBudget } from "@/lib/prospect-budget-email.functions";
import { isDemo } from "@/lib/demo/mode";
import { demoSendProspectBudget } from "@/lib/demo/client";
import { demoEmailNotice } from "@/lib/demo/notice";
import {
  VAT_PERCENTAGES,
  budgetTotal,
  parseVatPercentage,
  vatAt,
  vatLabel,
  vatPercentText,
  dateLocale,
  daysSince,
  formatDate,
  formatEUR,
  formatShortDate,
  isEmail,
  prospectNeedsFollowup,
  publicBudgetUrl,
} from "@/lib/rules";
import { BudgetLines, type BudgetLinePatch } from "@/components/budget-lines";
import { EmptyState, Field, Pill, SimpleSelect } from "@/components/bits";
import { AddLineControls, type NewLine, type NewLineCost } from "@/components/add-line-controls";
import { ImportBudgetDialog } from "@/components/wedding/budget-import";
import { CostsPanel } from "@/components/wedding/costs-tab";
import { prospectTone } from "@/components/prospect-bits";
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

export const Route = createFileRoute("/_authenticated/_admin/prospeccion/$prospectId")({
  loader: async ({ context, params }) => {
    const [data] = await Promise.all([
      context.queryClient.ensureQueryData(prospectQuery(params.prospectId)),
      context.queryClient.ensureQueryData(usersQuery),
    ]);
    if (!data) throw notFound();
  },
  head: () => ({
    meta: [{ title: "Prospecto · Momento280" }, { name: "robots", content: "noindex" }],
  }),
  component: ProspectPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const NONE = "none";

function ProspectPage() {
  const { prospectId } = Route.useParams();
  const { data } = useSuspenseQuery(prospectQuery(prospectId));
  if (!data) return <RouteNotFound />;
  return (
    <ProspectView
      key={data.prospect.id}
      prospect={data.prospect}
      items={data.items}
      costs={data.costs}
    />
  );
}

type ProspectData = NonNullable<
  Awaited<ReturnType<NonNullable<ReturnType<typeof prospectQuery>["queryFn"]>>>
>;
type Item = ProspectData["items"][number];

function ProspectView({
  prospect,
  items,
  costs,
}: {
  prospect: Prospect;
  items: Item[];
  costs: ProspectData["costs"];
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: users } = useSuspenseQuery(usersQuery);
  const { data: products = [] } = useQuery(productsQuery);
  const team = users.filter((u) => u.role === "admin");
  const refresh = () => qc.invalidateQueries({ queryKey: ["prospects"] });
  const fail = () => toast.error(tr("No se ha podido guardar."));
  const [converting, setConverting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [form, setForm] = useState({
    name: prospect.contact_name,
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
  const vatPercentage = Number(prospect.vat_percentage);
  const totals = vatAt(budgetTotal(items), vatPercentage);
  const [email, setEmail] = useState(prospect.contact_email ?? "");
  const [confirmingSend, setConfirmingSend] = useState(false);
  /** Saves the client's email when it has changed. False when it is not a usable address. */
  const saveEmail = async (): Promise<boolean> => {
    const next = email.trim();
    if (next === (prospect.contact_email ?? "")) return true;
    if (next && !isEmail(next)) {
      toast.error(tr("Ese email no parece correcto."));
      return false;
    }
    const { error } = await supabase
      .from("prospects")
      .update({ contact_email: next || null })
      .eq("id", prospect.id);
    if (error) {
      fail();
      return false;
    }
    toast.success(tr("Email guardado."));
    void refresh();
    return true;
  };
  const sendBudget = useServerFn(sendProspectBudget);
  const send = useMutation({
    mutationFn: async () => {
      if (!(await saveEmail())) return null;
      if (isDemo()) {
        demoEmailNotice();
        return { ok: true as const, email: demoSendProspectBudget(prospect.id), pdf: true };
      }
      return sendBudget({ data: { prospectId: prospect.id } });
    },
    onSuccess: (res) => {
      if (!res) return;
      if (res.ok) {
        if (res.pdf) toast.success(tr("Presupuesto enviado a {0}", { 0: res.email }));
        else
          toast.warning(
            tr("Presupuesto enviado a {0}, pero sin el PDF adjunto: no se ha podido generar.", {
              0: res.email,
            }),
          );
      } else if (res.error === "sin_email")
        toast.warning(tr("Añade un email para poder enviar el presupuesto"));
      else if (res.error === "sin_lineas")
        toast.warning(tr("Añade alguna línea al presupuesto antes de enviarlo."));
      else if (res.error === "bloqueado")
        toast.error(tr("Esa dirección no admite nuestros emails (se dio de baja o los rechazó)."));
      else toast.error(tr("No se ha podido enviar el email. Inténtalo de nuevo."));
      void refresh();
    },
    onError: () => toast.error(tr("No se ha podido enviar el email. Inténtalo de nuevo.")),
  });
  const askToSend = () => {
    if (!isEmail(email)) {
      toast.warning(tr("Añade un email para poder enviar el presupuesto"));
      return;
    }
    setConfirmingSend(true);
  };
  const saveDetails = () =>
    update.mutate(
      {
        contact_name: form.name.trim(),
        contact_phone: form.phone.trim() || null,
        wedding_date: form.date || null,
        venue: form.venue.trim() || null,
        guests: form.guests ? Number(form.guests) : null,
        source: form.source,
        assigned_to: form.assigned === NONE ? null : form.assigned,
        notes: form.notes,
      },
      { onSuccess: () => toast.success(tr("Datos guardados.")) },
    );

  const addItem = useMutation({
    mutationFn: async ({
      line,
      cost,
    }: {
      line: Omit<NewLine, "product_id">;
      cost: NewLineCost | null;
    }) => {
      const { data: row, error } = await supabase
        .from("prospect_budget_items")
        .insert({ ...line, prospect_id: prospect.id, quantity: 1 })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      if (cost) {
        const res = await supabase
          .from("prospect_item_costs")
          .insert({ ...cost, prospect_item_id: row.id, cost_type: "proveedor", quantity: 1 });
        if (res.error) throw new Error(res.error.message);
      }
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
      const { error } = await supabase.rpc("reorder_prospect_items", {
        _prospect_id: prospect.id,
        _ids: ids,
      });
      if (error) throw new Error(error.message);
    },
    onError: () => toast.error(tr("No se ha podido guardar el orden.")),
    onSettled: refresh,
  });
  const pdf = useMutation({
    mutationFn: () =>
      downloadBudgetPdf({
        title: prospect.contact_name,
        date: prospect.wedding_date,
        items,
        withVat: true,
        vatPercentage,
        filename: budgetPdfName(prospect.contact_name),
      }),
    onError: () => toast.error(tr("No se ha podido generar el PDF.")),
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
    onError: () => toast.error(tr("No se ha podido eliminar el prospecto.")),
  });

  return (
    <div>
      <Link
        to="/prospeccion"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> {tr("Prospección")}
      </Link>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow mb-1">
            {tr("Prospecto ·")} {labelOf(PROSPECT_SOURCES, prospect.source)}
          </p>
          <h1 className="text-4xl break-words sm:text-5xl">{prospect.contact_name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Pill tone={prospectTone(prospect.status)}>
              {labelOf(PROSPECT_STATUSES, prospect.status)}
            </Pill>
            <span>
              {tr("desde hace")} {daysSince(prospect.status_changed_at)} {tr("días")}
            </span>
            {prospectNeedsFollowup(prospect) && (
              <Pill tone="red">{tr("Toca hacer seguimiento")}</Pill>
            )}
          </div>
          <div className="relative mt-3 w-full max-w-sm">
            <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label={tr("Email del cliente")}
              type="email"
              className="pl-9"
              placeholder={tr("Email del cliente")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => void saveEmail()}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SimpleSelect
            label={tr("Estado del prospecto")}
            className="w-52"
            value={prospect.status}
            onChange={(status) => update.mutate({ status })}
            options={PROSPECT_STATUSES}
          />
          {prospect.wedding_id ? (
            <Button asChild variant="gold">
              <Link to="/bodas/$bodaId" params={{ bodaId: prospect.wedding_id }}>
                <Heart /> {tr("Ver la boda")}
              </Link>
            </Button>
          ) : (
            <Button variant="gold" onClick={() => setConverting(true)}>
              <Heart /> {tr("Convertir en boda")}
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6">
        <section
          aria-label={tr("Datos de contacto")}
          className="grid content-start gap-4 rounded-xl border bg-card p-5 shadow-soft"
        >
          <h2 className="text-2xl">{tr("Contacto y notas")}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={tr("Nombre")} className="sm:col-span-2 lg:col-span-3">
              <Input
                aria-label={tr("Nombre del contacto")}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label={tr("Teléfono")}>
              <Input
                aria-label={tr("Teléfono")}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </Field>
            <Field label={tr("Fecha de la boda")}>
              <Input
                aria-label={tr("Fecha de la boda")}
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />
            </Field>
            <Field label={tr("Invitados")}>
              <Input
                aria-label={tr("Invitados")}
                type="number"
                min={0}
                value={form.guests}
                onChange={(e) => setForm({ ...form, guests: e.target.value })}
              />
            </Field>
            <Field label={tr("Lugar")} className="sm:col-span-2">
              <Input
                aria-label={tr("Lugar")}
                value={form.venue}
                onChange={(e) => setForm({ ...form, venue: e.target.value })}
              />
            </Field>
            <Field label={tr("Origen")}>
              <SimpleSelect
                label={tr("Origen")}
                value={form.source}
                onChange={(source) => setForm({ ...form, source })}
                options={PROSPECT_SOURCES}
              />
            </Field>
            <Field label={tr("Responsable")}>
              <SimpleSelect
                label={tr("Responsable")}
                value={form.assigned}
                onChange={(assigned) => setForm({ ...form, assigned })}
                options={[
                  { value: NONE, label: tr("Sin asignar") },
                  ...team.map((u) => ({ value: u.id, label: u.full_name })),
                ]}
              />
            </Field>
            <Field label={tr("Notas")} className="sm:col-span-2 lg:col-span-4">
              <Textarea
                aria-label={tr("Notas")}
                rows={3}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </Field>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              disabled={!dirty || !form.name.trim() || update.isPending}
              onClick={saveDetails}
            >
              {tr("Guardar datos")}
            </Button>
            <Button
              variant="ghost"
              className="text-destructive hover:text-destructive"
              onClick={() => setDeleting(true)}
            >
              <Trash2 /> {tr("Eliminar prospecto")}
            </Button>
          </div>
        </section>

        <section aria-label={tr("Presupuesto")} className="grid content-start gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 shadow-soft">
            <div className="grid gap-2">
              <h2 className="text-2xl">{tr("Presupuesto")}</h2>
              <VatPicker
                value={vatPercentage}
                disabled={update.isPending}
                onChange={(vat_percentage) => update.mutate({ vat_percentage })}
              />
            </div>
            <dl
              className="grid grid-cols-[auto_auto] items-baseline justify-end gap-x-6 gap-y-1 text-sm"
              data-testid="prospect-totals"
            >
              <dt className="text-muted-foreground">{tr("Subtotal")}</dt>
              <dd className="text-right" data-testid="prospect-subtotal">
                {formatEUR(totals.subtotal)}
              </dd>
              <dt className="text-muted-foreground">{vatLabel(vatPercentage)}</dt>
              <dd className="text-right" data-testid="prospect-vat">
                {formatEUR(totals.vat)}
              </dd>
              <dt className="font-medium">{tr("Total")}</dt>
              <dd className="text-right font-display text-3xl" data-testid="prospect-total">
                {formatEUR(totals.total)}
              </dd>
            </dl>
            <div className="flex w-full flex-wrap items-center justify-end gap-3">
              <Button variant="outline" onClick={() => setImporting(true)}>
                <FileUp /> {tr("Importar presupuesto")}
              </Button>
              <Button
                variant="outline"
                disabled={items.length === 0 || pdf.isPending}
                onClick={() => pdf.mutate()}
              >
                <Download /> {tr("Descargar PDF")}
              </Button>
              <div className="grid justify-items-start gap-1">
                <Button disabled={items.length === 0 || send.isPending} onClick={askToSend}>
                  <Send />{" "}
                  {send.isPending
                    ? tr("Enviando…")
                    : prospect.sent_at
                      ? tr("Reenviar presupuesto")
                      : tr("Enviar presupuesto por email")}
                </Button>
                {prospect.sent_at && (
                  <span className="text-xs text-muted-foreground" data-testid="sent-at">
                    {tr("Enviado el {0}", { 0: formatDate(prospect.sent_at.slice(0, 10)) })}
                  </span>
                )}
              </div>
            </div>
          </div>
          <PublicLink prospect={prospect} />
          {items.length === 0 ? (
            <EmptyState
              title={tr("Presupuesto vacío")}
              hint={tr(
                "Añade productos del catálogo, una línea libre o importa un presupuesto hecho fuera.",
              )}
            />
          ) : (
            <BudgetLines
              items={items}
              editable
              onUpdate={(id, patch) => updateItem.mutate({ id, patch })}
              onRemove={(id) => removeItem.mutate(id)}
              onReorder={(ids) => reorder.mutate(ids)}
            />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <AddLineControls
              products={products}
              onAdd={({ product_id: _p, ...line }, cost) => addItem.mutate({ line, cost })}
            />
            <Button
              variant="outline"
              onClick={() =>
                addItem.mutate({
                  line: {
                    name: tr("Nuevo concepto"),
                    description: null,
                    unit_price: 0,
                    category: null,
                  },
                  cost: null,
                })
              }
            >
              <Plus /> {tr("Línea libre")}
            </Button>
          </div>
        </section>

        <section aria-label={tr("Costes y margen")} className="grid content-start gap-4">
          <h2 className="text-2xl">{tr("Costes y margen")}</h2>
          <CostsPanel
            items={items}
            costs={costs.map((c) => ({ ...c, item_id: c.prospect_item_id }))}
            table="prospect_item_costs"
            emptyHint={tr(
              "Añade primero las líneas del presupuesto; después podrás registrar lo que cuesta cada una.",
            )}
            onChanged={refresh}
          />
        </section>
      </div>

      <ImportBudgetDialog
        target={{ prospectId: prospect.id }}
        existingLines={items.length}
        open={importing}
        onOpenChange={setImporting}
        onDone={() => void refresh()}
      />
      {converting && (
        <ConvertDialog
          prospect={prospect}
          lines={items.length}
          onClose={() => setConverting(false)}
        />
      )}

      <AlertDialog open={confirmingSend} onOpenChange={setConfirmingSend}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("Enviar presupuesto por email")}</AlertDialogTitle>
            <AlertDialogDescription>
              {tr("Se enviará el presupuesto a {0}. ¿Enviar?", { 0: email.trim() })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => send.mutate()}>{tr("Enviar")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleting} onOpenChange={setDeleting}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {tr("¿Eliminar a")} {prospect.contact_name}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {tr("Se borrará el prospecto con su presupuesto.")}{" "}
              {prospect.wedding_id
                ? tr("La boda creada a partir de él no se toca.")
                : tr("No se puede deshacer.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => remove.mutate()}>{tr("Eliminar")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** The link the client opens without an account, and whether they have opened it. */
function PublicLink({ prospect }: { prospect: Prospect }) {
  const url = publicBudgetUrl(prospect.public_token);
  return (
    <div
      data-testid="public-link"
      className="grid gap-2 rounded-xl border bg-card p-4 shadow-soft sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
    >
      <div className="min-w-0">
        <p className="eyebrow mb-1">{tr("Enlace público")}</p>
        <p className="truncate text-sm">
          {tr("Enlace:")} <span className="font-medium">{url.replace("https://", "")}</span>
        </p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            {prospect.budget_viewed_at ? (
              <>
                <Eye className="size-4 text-gold-deep" />
                {tr("Visto {0}", {
                  0: formatDistanceToNow(new Date(prospect.budget_viewed_at), {
                    addSuffix: true,
                    locale: dateLocale(),
                  }),
                })}
              </>
            ) : (
              <>
                <EyeOff className="size-4" /> {tr("No abierto todavía")}
              </>
            )}
          </span>
          {prospect.accepted_at && (
            <span>
              {tr("Aceptado el {0}", { 0: formatDate(prospect.accepted_at.slice(0, 10)) })}
            </span>
          )}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              toast.success(tr("Enlace copiado."));
            } catch {
              toast.error(tr("No se ha podido copiar el enlace."));
            }
          }}
        >
          <Copy /> {tr("Copiar enlace")}
        </Button>
        <Button asChild variant="ghost">
          <Link to="/presupuesto/$token" params={{ token: prospect.public_token }} target="_blank">
            <ExternalLink /> {tr("Abrir")}
          </Link>
        </Button>
      </div>
    </div>
  );
}

function ConvertDialog({
  prospect,
  lines,
  onClose,
}: {
  prospect: Prospect;
  lines: number;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState(`Boda ${prospect.contact_name}`);
  const [date, setDate] = useState(prospect.wedding_date ?? "");
  const [guests, setGuests] = useState(prospect.guests != null ? String(prospect.guests) : "");
  const convert = useMutation({
    mutationFn: async () => {
      // The database accepts an unknown guest count; the generated type does not say so.
      const { data, error } = await supabase.rpc("convert_prospect_to_wedding", {
        _prospect_id: prospect.id,
        _name: name.trim(),
        _wedding_date: date,
        _guests: (guests ? Number(guests) : null) as number,
      });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: (id) => {
      toast.success(tr("Boda creada con el presupuesto del prospecto."));
      void qc.invalidateQueries();
      void navigate({ to: "/bodas/$bodaId", params: { bodaId: id } });
    },
    onError: () => toast.error(tr("No se ha podido crear la boda.")),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{tr("Convertir en boda")}</DialogTitle>
          <DialogDescription>
            {tr("Se crea una boda nueva con")}{" "}
            {lines === 1 ? tr("la línea") : tr("las {0} líneas", { 0: lines })}{" "}
            {tr(
              "del presupuesto y sus costes. El prospecto pasa a «Aceptado» y queda enlazado a la boda.",
            )}
            {prospect.wedding_date
              ? tr(" Fecha prevista: {0}.", { 0: formatShortDate(prospect.wedding_date) })
              : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={tr("Nombre de la boda")} className="sm:col-span-2">
            <Input
              aria-label={tr("Nombre de la boda")}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label={tr("Fecha")}>
            <Input
              aria-label={tr("Fecha de la boda")}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
          <Field label={tr("Invitados")}>
            <Input
              aria-label={tr("Invitados")}
              type="number"
              min={0}
              value={guests}
              onChange={(e) => setGuests(e.target.value)}
            />
          </Field>
        </div>
        <DialogFooter>
          <Button
            variant="gold"
            disabled={!name.trim() || !date || convert.isPending}
            onClick={() => convert.mutate()}
          >
            {tr("Crear boda")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const OTHER_VAT = "otro";

/** The VAT applied to this prospect's budget: one of the usual percentages or one typed by hand. */
function VatPicker({
  value,
  disabled,
  onChange,
}: {
  value: number;
  disabled: boolean;
  onChange: (percentage: number) => void;
}) {
  const [custom, setCustom] = useState(!VAT_PERCENTAGES.includes(value));
  const [text, setText] = useState(vatPercentText(value));
  const commit = () => {
    const next = parseVatPercentage(text);
    if (next === null) {
      toast.error(tr("Escribe un porcentaje de IVA entre 0 y 100."));
      setText(vatPercentText(value));
    } else if (next !== value) onChange(next);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-muted-foreground">{tr("IVA aplicable")}</span>
      <SimpleSelect
        label={tr("IVA aplicable")}
        className="h-9 w-44"
        disabled={disabled}
        value={custom ? OTHER_VAT : String(value)}
        onChange={(v) => {
          if (v === OTHER_VAT) {
            setCustom(true);
            setText(vatPercentText(value));
            return;
          }
          setCustom(false);
          if (Number(v) !== value) onChange(Number(v));
        }}
        options={[
          ...VAT_PERCENTAGES.map((p) => ({
            value: String(p),
            label: p === 0 ? tr("0 % (exento)") : `${p} %`,
          })),
          { value: OTHER_VAT, label: tr("Otro porcentaje…") },
        ]}
      />
      {custom && (
        <span className="flex items-center gap-1.5">
          <Input
            aria-label={tr("Porcentaje de IVA")}
            inputMode="decimal"
            className="h-9 w-20"
            value={text}
            disabled={disabled}
            onChange={(e) => setText(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
          <span className="text-sm text-muted-foreground">%</span>
        </span>
      )}
    </div>
  );
}
