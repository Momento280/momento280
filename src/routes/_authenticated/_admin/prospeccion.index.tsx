import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, Clock, Eye, EyeOff, MessageCircle, Plus, Search, Send, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/lib/db";
import { prospectsQuery, type Prospect } from "@/lib/queries";
import { sendProspectReminderNow } from "@/lib/prospect-budget-email.functions";
import { isDemo } from "@/lib/demo/mode";
import { demoSendProspectReminder } from "@/lib/demo/client";
import { demoEmailNotice } from "@/lib/demo/notice";
import { PROSPECT_SOURCES, PROSPECT_STATUSES, labelOf } from "@/lib/labels";
import {
  PROSPECT_FOLLOWUP_DAYS,
  budgetTotal,
  vatAt,
  conversionRate,
  daysSince,
  formatEUR,
  formatPct,
  formatShortDate,
  isEmail,
  prospectAwaitingReply,
  prospectNeedsAttention,
  prospectNeedsFollowup,
  remindersSent,
  whatsappLink,
} from "@/lib/rules";
import { cn } from "@/lib/utils";
import { EmptyState, Field, Pill, SimpleSelect } from "@/components/bits";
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

const searchSchema = z.object({ q: z.string().optional(), estado: z.string().optional() });

export const Route = createFileRoute("/_authenticated/_admin/prospeccion/")({
  validateSearch: searchSchema,
  loader: ({ context }) => context.queryClient.ensureQueryData(prospectsQuery),
  head: () => ({
    meta: [
      { title: tr("Prospección · Momento280") },
      { name: "description", content: tr("Presupuestos para clientes potenciales de Momento280.") },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ProspectsPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const EMPTY = {
  name: "",
  email: "",
  phone: "",
  date: "",
  venue: "",
  guests: "",
  source: "email",
  notes: "",
};

function ProspectsPage() {
  const { data } = useSuspenseQuery(prospectsQuery);
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const go = useNavigate();
  const qc = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const { prospects, items } = data;
  const [reminding, setReminding] = useState<Prospect | null>(null);
  const [rejecting, setRejecting] = useState<Prospect | null>(null);
  const attention = prospects.filter((p) => prospectNeedsAttention(p)).length;
  const refresh = () => qc.invalidateQueries({ queryKey: ["prospects"] });

  const sendReminder = useServerFn(sendProspectReminderNow);
  const remind = useMutation({
    mutationFn: async (p: Prospect) => {
      if (isDemo()) {
        demoEmailNotice();
        return { ok: true as const, email: demoSendProspectReminder(p.id) };
      }
      return sendReminder({ data: { prospectId: p.id } });
    },
    onSuccess: (res) => {
      if (res.ok) toast.success(tr("Recordatorio enviado a {0}", { 0: res.email }));
      else if (res.error === "sin_email")
        toast.warning(tr("Añade un email al prospecto para poder enviarle un recordatorio."));
      else if (res.error === "no_aplica")
        toast.warning(tr("Este prospecto ya no está esperando respuesta."));
      else if (res.error === "bloqueado")
        toast.error(tr("Esa dirección no admite nuestros emails (se dio de baja o los rechazó)."));
      else toast.error(tr("No se ha podido enviar el email. Inténtalo de nuevo."));
      void refresh();
    },
    onError: () => toast.error(tr("No se ha podido enviar el email. Inténtalo de nuevo.")),
  });
  const reject = useMutation({
    mutationFn: async (p: Prospect) => {
      const { error } = await supabase
        .from("prospects")
        .update({ status: "rechazado" })
        .eq("id", p.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success(tr("Prospecto marcado como rechazado."));
      void refresh();
    },
    onError: () => toast.error(tr("No se ha podido guardar.")),
  });
  const askToRemind = (p: Prospect) => {
    if (!isEmail(p.contact_email ?? "")) {
      toast.warning(tr("Añade un email al prospecto para poder enviarle un recordatorio."));
      return;
    }
    setReminding(p);
  };

  /** What the client would pay: the active lines plus the prospect's VAT. */
  const totalOf = (p: { id: string; vat_percentage: number }) =>
    vatAt(budgetTotal(items.filter((i) => i.prospect_id === p.id)), Number(p.vat_percentage)).total;
  const rate = conversionRate(prospects);
  const waiting = prospects
    .filter((p) => prospectNeedsFollowup(p))
    .sort((a, b) => a.status_changed_at.localeCompare(b.status_changed_at));
  const q = (search.q ?? "").trim().toLowerCase();
  const filtered = prospects.filter(
    (p) =>
      (!q || p.contact_name.toLowerCase().includes(q)) &&
      (!search.estado || p.status === search.estado),
  );

  const setFilter = (key: "q" | "estado", value: string) =>
    navigate({
      to: ".",
      search: (prev) => ({ ...prev, [key]: value && value !== "todos" ? value : undefined }),
      replace: true,
    });

  const create = useMutation({
    mutationFn: async () => {
      const { data: row, error } = await supabase
        .from("prospects")
        .insert({
          contact_name: form.name.trim(),
          contact_email: form.email.trim() || null,
          contact_phone: form.phone.trim() || null,
          wedding_date: form.date || null,
          venue: form.venue.trim() || null,
          guests: form.guests ? Number(form.guests) : null,
          source: form.source,
          notes: form.notes.trim(),
        })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      return row.id;
    },
    onSuccess: (id) => {
      setCreating(false);
      setForm(EMPTY);
      void qc.invalidateQueries({ queryKey: ["prospects"] });
      void go({ to: "/prospeccion/$prospectId", params: { prospectId: id } });
    },
    onError: () => toast.error(tr("No se ha podido crear el prospecto.")),
  });

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow mb-1">{tr("Presupuestos sin boda")}</p>
          <h1 className="flex items-center gap-3 text-3xl sm:text-4xl">
            {tr("Prospección")}
            {attention > 0 && (
              <span
                data-testid="attention-badge"
                title={tr("Enviados hace más de 5 días, sin respuesta y sin recordatorio")}
                aria-label={tr("{0} necesitan atención", { 0: attention })}
                className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-destructive px-2 font-sans text-sm font-medium text-destructive-foreground"
              >
                {attention}
              </span>
            )}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="gold" onClick={() => setCreating(true)}>
            <Plus /> {tr("Nuevo prospecto")}
          </Button>
        </div>
      </div>

      <section aria-label={tr("Resumen")} className="mb-6 grid gap-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-7">
          {PROSPECT_STATUSES.map((s) => {
            const active = search.estado === s.value;
            return (
              <button
                key={s.value}
                type="button"
                aria-pressed={active}
                data-testid={`prospect-count-${s.value}`}
                onClick={() => setFilter("estado", active ? "" : s.value)}
                className={cn(
                  "rounded-xl border bg-card p-4 text-left shadow-soft transition-colors hover:border-gold",
                  active && "border-gold bg-gold-soft",
                )}
              >
                <p className="font-display text-3xl">
                  {prospects.filter((p) => p.status === s.value).length}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">{s.label}</p>
              </button>
            );
          })}
          <div
            className="rounded-xl border bg-primary p-4 text-primary-foreground shadow-soft"
            data-testid="prospect-conversion"
          >
            <p className="font-display text-3xl">{rate === null ? "—" : formatPct(rate)}</p>
            <p className="mt-1 text-sm opacity-80">{tr("Tasa de conversión")}</p>
          </div>
        </div>

        {waiting.length > 0 && (
          <div
            className="rounded-xl border border-gold/50 bg-gold-soft p-4 text-gold-foreground"
            data-testid="prospect-followup"
          >
            <p className="flex items-center gap-2 font-medium">
              <Clock className="size-4" /> {tr("Sin respuesta desde hace más de")}{" "}
              {PROSPECT_FOLLOWUP_DAYS} {tr("días")}
            </p>
            <ul className="mt-2 grid gap-1 sm:grid-cols-2">
              {waiting.map((p) => (
                <li key={p.id}>
                  <Link
                    to="/prospeccion/$prospectId"
                    params={{ prospectId: p.id }}
                    className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-background/60"
                  >
                    <span className="min-w-0 truncate">
                      {p.contact_name} · {labelOf(PROSPECT_STATUSES, p.status)}
                    </span>
                    <span className="shrink-0">
                      {daysSince(p.status_changed_at)} {tr("días")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <Field label={tr("Buscar")}>
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input
              aria-label={tr("Buscar prospecto")}
              className="pl-8"
              placeholder={tr("Nombre del contacto")}
              value={search.q ?? ""}
              onChange={(e) => setFilter("q", e.target.value)}
            />
          </div>
        </Field>
        <Field label={tr("Estado")}>
          <SimpleSelect
            label={tr("Filtrar por estado")}
            value={search.estado ?? "todos"}
            onChange={(v) => setFilter("estado", v)}
            options={[{ value: "todos", label: tr("Todos") }, ...PROSPECT_STATUSES]}
          />
        </Field>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={
            prospects.length === 0
              ? tr("Todavía no hay prospectos")
              : tr("Ningún prospecto con ese filtro")
          }
          hint={
            prospects.length === 0
              ? tr("Crea uno para preparar su presupuesto sin abrir una boda.")
              : tr("Prueba con otro nombre o estado.")
          }
        />
      ) : (
        <ul className="grid gap-2">
          {filtered.map((p) => (
            <li
              key={p.id}
              data-testid="prospect-card"
              className="rounded-xl border bg-card shadow-soft transition-colors hover:border-gold"
            >
              <Link
                to="/prospeccion/$prospectId"
                params={{ prospectId: p.id }}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 p-4 sm:grid-cols-[minmax(0,1fr)_auto_7rem_auto]"
              >
                <div className="min-w-0">
                  <p className="truncate font-display text-xl">{p.contact_name}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {p.wedding_date ? formatShortDate(p.wedding_date) : tr("Sin fecha")}
                    {p.venue ? ` · ${p.venue}` : ""} · {labelOf(PROSPECT_SOURCES, p.source)}
                  </p>
                </div>
                <Pill tone={prospectTone(p.status)}>{labelOf(PROSPECT_STATUSES, p.status)}</Pill>
                <p className="font-medium sm:text-right">{formatEUR(totalOf(p))}</p>
                <ArrowRight className="size-4 justify-self-end text-muted-foreground" />
              </Link>
              {prospectAwaitingReply(p) && (
                <FollowUp
                  prospect={p}
                  busy={remind.isPending || reject.isPending}
                  onRemind={() => askToRemind(p)}
                  onReject={() => setRejecting(p)}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      <AlertDialog open={reminding !== null} onOpenChange={(o) => !o && setReminding(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("Enviar recordatorio manual")}</AlertDialogTitle>
            <AlertDialogDescription>
              {tr("Se enviará un recordatorio del presupuesto a {0}. ¿Enviar?", {
                0: reminding?.contact_email?.trim() ?? "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => reminding && remind.mutate(reminding)}>
              {tr("Enviar")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={rejecting !== null} onOpenChange={(o) => !o && setRejecting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {tr("¿Marcar a {0} como rechazado?", { 0: rejecting?.contact_name ?? "" })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {tr(
                "Dejará de recibir recordatorios y su enlace público mostrará que el presupuesto ya no está disponible.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => rejecting && reject.mutate(rejecting)}>
              {tr("Marcar como rechazado")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">{tr("Nuevo prospecto")}</DialogTitle>
            <DialogDescription>
              {tr(
                "Un cliente potencial al que preparar un presupuesto, sin crear todavía la boda.",
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tr("Nombre del contacto")} className="sm:col-span-2">
              <Input
                aria-label={tr("Nombre del contacto")}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label={tr("Email")}>
              <Input
                aria-label={tr("Email")}
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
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
            <Field label={tr("Lugar")}>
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
            <Field label={tr("Notas")} className="sm:col-span-2">
              <Textarea
                aria-label={tr("Notas")}
                rows={3}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </Field>
          </div>
          <DialogFooter>
            <Button
              variant="gold"
              disabled={!form.name.trim() || create.isPending}
              onClick={() => create.mutate()}
            >
              {tr("Crear prospecto")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Where a prospect waiting on the client stands, and the quick ways to move it on. */
function FollowUp({
  prospect: p,
  busy,
  onRemind,
  onReject,
}: {
  prospect: Prospect;
  busy: boolean;
  onRemind: () => void;
  onReject: () => void;
}) {
  const reminders = remindersSent(p);
  const viewed = p.budget_viewed_at ? daysSince(p.budget_viewed_at) : null;
  const waiting = p.sent_at ? daysSince(p.sent_at) : null;
  const whatsapp = whatsappLink(p.contact_phone);
  return (
    <div
      data-testid="prospect-followup-row"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t px-4 py-3"
    >
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        {viewed === null ? (
          <Pill tone="red">
            <EyeOff className="size-3.5" /> {tr("No abierto")}
          </Pill>
        ) : (
          <Pill tone="gold">
            <Eye className="size-3.5" />{" "}
            {viewed === 0
              ? tr("Visto hoy")
              : viewed === 1
                ? tr("Visto hace 1 día")
                : tr("Visto hace {0} días", { 0: viewed })}
          </Pill>
        )}
        {reminders > 0 && (
          <Pill>
            {reminders === 1 ? tr("1er recordatorio enviado") : tr("2 recordatorios enviados")}
          </Pill>
        )}
        {waiting !== null && (
          <span>
            {waiting === 0
              ? tr("Enviado hoy")
              : waiting === 1
                ? tr("Sin respuesta desde hace 1 día")
                : tr("Sin respuesta desde hace {0} días", { 0: waiting })}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" disabled={busy} onClick={onRemind}>
          <Send /> {tr("Enviar recordatorio manual")}
        </Button>
        {whatsapp && (
          <Button asChild size="sm" variant="outline">
            <a href={whatsapp} target="_blank" rel="noreferrer">
              <MessageCircle /> {tr("Llamar/WhatsApp")}
            </a>
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          className="text-destructive hover:text-destructive"
          disabled={busy}
          onClick={onReject}
        >
          <X /> {tr("Marcar como rechazado")}
        </Button>
      </div>
    </div>
  );
}
