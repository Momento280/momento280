import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Copy,
  Heart,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  StickyNote,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useBudgetEmail } from "@/hooks/use-budget-email";
import {
  leadEmailsQuery,
  leadQuery,
  leadsQuery,
  templatesQuery,
  usersQuery,
  type AppUser,
  type Lead,
} from "@/lib/queries";
import { ACTIVITY_TYPES, LEAD_SOURCES, LEAD_STATUSES, labelOf } from "@/lib/labels";
import { daysWithoutActivity, formatDateTime, isStaleLead, renderTemplate } from "@/lib/rules";
import { deleteLeads } from "@/lib/leads";
import { copyImage, removeImages, uploadImage } from "@/lib/media";
import { Field, FileButton, MediaImage, Pill, SimpleSelect } from "@/components/bits";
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

export const Route = createFileRoute("/_authenticated/_admin/leads/$leadId")({
  loader: async ({ context, params }) => {
    const [data] = await Promise.all([
      context.queryClient.ensureQueryData(leadQuery(params.leadId)),
      context.queryClient.ensureQueryData(usersQuery),
    ]);
    if (!data) throw notFound();
  },
  head: () => ({ meta: [{ title: "Lead · Momento280" }, { name: "robots", content: "noindex" }] }),
  component: LeadPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

type LeadData = NonNullable<
  Awaited<ReturnType<NonNullable<ReturnType<typeof leadQuery>["queryFn"]>>>
>;

const ICONS = {
  llamada: Phone,
  email: Mail,
  whatsapp: MessageCircle,
  reunion: Users,
  nota: StickyNote,
} as const;

function LeadPage() {
  const { leadId } = Route.useParams();
  const { data } = useSuspenseQuery(leadQuery(leadId));
  const { data: users } = useSuspenseQuery(usersQuery);
  const planners = users.filter((u) => u.role === "planner");
  if (!data) return <RouteNotFound />;
  return <LeadView data={data} planners={planners} />;
}

function LeadView({ data, planners }: { data: LeadData; planners: AppUser[] }) {
  const qc = useQueryClient();
  const [activityOpen, setActivityOpen] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const navigate = useNavigate();
  const { lead, activities, wedding } = data;
  const refresh = () => qc.invalidateQueries({ queryKey: ["leads"] });

  const budgetEmail = useBudgetEmail();
  const update = useMutation({
    mutationFn: async (patch: Partial<Lead>) => {
      const { error } = await supabase.from("leads").update(patch).eq("id", lead.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: (_data, patch) => {
      toast.success(tr("Lead guardado."));
      void refresh();
      if (patch.status === "presupuesto_enviado") budgetEmail.mutate(lead.id);
    },
    onError: () => toast.error(tr("No se ha podido guardar.")),
  });

  const addImages = useMutation({
    mutationFn: async (files: File[]) => {
      const paths = await Promise.all(files.map((f) => uploadImage(`leads/${lead.id}`, f)));
      const { error } = await supabase
        .from("leads")
        .update({ images: [...lead.images, ...paths] })
        .eq("id", lead.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: () => toast.error(tr("No se han podido subir las imágenes.")),
  });

  const removeImage = useMutation({
    mutationFn: async (path: string) => {
      const { error } = await supabase
        .from("leads")
        .update({ images: lead.images.filter((p) => p !== path) })
        .eq("id", lead.id);
      if (error) throw new Error(error.message);
      await removeImages([path]);
    },
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: () => deleteLeads([lead.id]),
    onSuccess: async () => {
      toast.success(tr("Lead eliminado."));
      await navigate({ to: "/leads" });
      qc.removeQueries({ queryKey: ["leads", lead.id] });
      void qc.invalidateQueries({ queryKey: leadsQuery.queryKey, exact: true });
    },
    onError: () => toast.error(tr("No se ha podido eliminar el lead.")),
  });

  const days = daysWithoutActivity(lead);

  return (
    <div>
      <Link
        to="/leads"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> {tr("Leads")}
      </Link>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow mb-1">
            {tr("Lead ·")} {labelOf(LEAD_SOURCES, lead.source)}
          </p>
          <h1 className="text-4xl">{lead.contact_name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>
              {tr("Entrada:")} {formatDateTime(lead.created_at)}
            </span>
            <span>·</span>
            <span>
              {tr("Último contacto:")}{" "}
              {lead.last_contact_at ? formatDateTime(lead.last_contact_at) : "ninguno"}
            </span>
            {isStaleLead(lead) && (
              <Pill tone="red">
                {days} {tr("días sin actividad")}
              </Pill>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SimpleSelect
            label={tr("Estado del lead")}
            className="w-52"
            value={lead.status}
            onChange={(status) => update.mutate({ status })}
            options={LEAD_STATUSES}
          />
          {lead.status === "aceptado" &&
            (wedding ? (
              <Button asChild variant="outline">
                <Link to="/bodas/$bodaId" params={{ bodaId: wedding.id }}>
                  <Heart /> {tr("Ver")} {wedding.name}
                </Link>
              </Button>
            ) : (
              <Button variant="gold" onClick={() => setConvertOpen(true)}>
                <Heart /> {tr("Crear proyecto de boda")}
              </Button>
            ))}
          <Button
            variant="outline"
            className="text-destructive hover:text-destructive"
            disabled={remove.isPending}
            onClick={() => setRemoveOpen(true)}
          >
            <Trash2 /> {tr("Eliminar")}
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-6">
          <section className="rounded-xl border bg-card p-5 shadow-soft">
            <h2 className="mb-4 text-2xl">{tr("Datos del lead")}</h2>
            <LeadForm
              key={lead.id + lead.status}
              initial={leadToValues(lead)}
              planners={planners}
              showDiscard={lead.status === "descartado"}
              onSubmit={(v) => update.mutate(valuesToRow(v))}
              footer={
                <div className="flex justify-end">
                  <Button type="submit" disabled={update.isPending}>
                    {tr("Guardar cambios")}
                  </Button>
                </div>
              }
            />
          </section>

          <section className="rounded-xl border bg-card p-5 shadow-soft">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl">{tr("Imágenes del primer contacto")}</h2>
              <FileButton
                label={tr("Subir imágenes")}
                multiple
                disabled={addImages.isPending}
                onFiles={(f) => addImages.mutate(f)}
              />
            </div>
            {lead.images.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {tr("Todavía no hay imágenes de inspiración.")}
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {lead.images.map((p) => (
                  <div key={p} className="group relative">
                    <MediaImage
                      path={p}
                      alt={tr("Inspiración del lead")}
                      className="aspect-square w-full rounded-lg"
                    />
                    <button
                      type="button"
                      aria-label={tr("Quitar imagen")}
                      onClick={() => removeImage.mutate(p)}
                      className="absolute top-1.5 right-1.5 rounded-full bg-background/90 p-1 shadow-sm"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <FollowupEmail lead={lead} />
        </div>

        <section className="content-start rounded-xl border bg-card p-5 shadow-soft">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-2xl">{tr("Seguimiento")}</h2>
            <Button onClick={() => setActivityOpen(true)}>
              <Plus /> {tr("Registrar actividad")}
            </Button>
          </div>
          {activities.length === 0 && (
            <p className="text-sm text-muted-foreground">{tr("Sin actividad registrada.")}</p>
          )}
          <ol className="relative grid gap-5 border-l border-border pl-5">
            {activities.map((a) => {
              const Icon = ICONS[a.type as keyof typeof ICONS] ?? StickyNote;
              return (
                <li key={a.id} className="relative">
                  <span className="absolute top-0.5 -left-[2.05rem] flex size-6 items-center justify-center rounded-full border bg-background text-gold-deep">
                    <Icon className="size-3" />
                  </span>
                  <p className="text-sm font-medium">{labelOf(ACTIVITY_TYPES, a.type)}</p>
                  <p className="text-sm text-foreground/80">{a.description}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {formatDateTime(a.occurred_at)}
                    {a.author_name ? ` · ${a.author_name}` : ""}
                  </p>
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      <AlertDialog open={removeOpen} onOpenChange={setRemoveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-2xl">
              {tr("Eliminar a")} {lead.contact_name}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {tr("¿Seguro que quieres eliminar este lead? Esta acción no se puede deshacer.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => remove.mutate()}
            >
              {tr("Eliminar")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ActivityDialog leadId={lead.id} open={activityOpen} onOpenChange={setActivityOpen} />
      <ConvertDialog
        lead={lead}
        planners={planners}
        open={convertOpen}
        onOpenChange={setConvertOpen}
      />
    </div>
  );
}

function nowLocal(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

function ActivityDialog({
  leadId,
  open,
  onOpenChange,
}: {
  leadId: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const qc = useQueryClient();
  const [type, setType] = useState("llamada");
  const [description, setDescription] = useState("");
  const [when, setWhen] = useState(nowLocal);
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("lead_activities").insert({
        lead_id: leadId,
        type,
        description: description.trim(),
        occurred_at: new Date(when).toISOString(),
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success(tr("Actividad registrada."));
      setDescription("");
      onOpenChange(false);
      void qc.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: () => toast.error(tr("No se ha podido registrar.")),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{tr("Registrar actividad")}</DialogTitle>
          <DialogDescription>
            {tr("Queda guardada en el historial y actualiza el último contacto.")}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tr("Tipo")}>
              <SimpleSelect
                label={tr("Tipo de actividad")}
                value={type}
                onChange={setType}
                options={ACTIVITY_TYPES}
              />
            </Field>
            <Field label={tr("Fecha y hora")}>
              <Input
                aria-label={tr("Fecha y hora")}
                type="datetime-local"
                value={when}
                onChange={(e) => setWhen(e.target.value)}
              />
            </Field>
          </div>
          <Field label={tr("Resumen")}>
            <Textarea
              aria-label={tr("Resumen")}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
        </div>
        <DialogFooter>
          <Button disabled={!description.trim() || save.isPending} onClick={() => save.mutate()}>
            {tr("Guardar actividad")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ConvertDialog({
  lead,
  planners,
  open,
  onOpenChange,
}: {
  lead: Lead;
  planners: AppUser[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState(`Boda ${lead.contact_name}`);
  const [date, setDate] = useState(lead.wedding_date ?? "");
  const [guests, setGuests] = useState(
    lead.guests_estimate != null ? String(lead.guests_estimate) : "",
  );
  const [planner, setPlanner] = useState(lead.planner_id ?? "none");
  const create = useMutation({
    mutationFn: async () => {
      const id = crypto.randomUUID();
      const moodboard = await Promise.all(
        lead.images.map((p) => copyImage(p, `weddings/${id}/moodboard`)),
      );
      const { error } = await supabase.from("weddings").insert({
        id,
        name: name.trim(),
        wedding_date: date,
        guests: guests ? Number(guests) : null,
        lead_id: lead.id,
        planner_id: planner === "none" ? null : planner,
        moodboard,
      });
      if (error) throw new Error(error.message);
      return id;
    },
    onSuccess: (id) => {
      toast.success(tr("Proyecto de boda creado."));
      void qc.invalidateQueries();
      void navigate({ to: "/bodas/$bodaId", params: { bodaId: id } });
    },
    onError: () => toast.error(tr("No se ha podido crear la boda.")),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            {tr("Crear proyecto de boda")}
          </DialogTitle>
          <DialogDescription>
            {tr("Datos rellenados a partir del lead. El moodboard se copia a la boda.")}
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
          <Field label={tr("Fecha de la boda")}>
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
          <Field label={tr("Wedding planner")} className="sm:col-span-2">
            <SimpleSelect
              label={tr("Wedding planner")}
              value={planner}
              onChange={setPlanner}
              options={[
                { value: "none", label: tr("Sin planner") },
                ...planners.map((p) => ({ value: p.id, label: p.full_name })),
              ]}
            />
          </Field>
        </div>
        <DialogFooter>
          <Button
            variant="gold"
            disabled={!name.trim() || !date || create.isPending}
            onClick={() => create.mutate()}
          >
            {tr("Crear boda")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FollowupEmail({ lead }: { lead: Lead }) {
  const { data: templates = [] } = useQuery(templatesQuery);
  const { data: sent = [] } = useQuery(leadEmailsQuery(lead.id));
  const [key, setKey] = useState("recordatorio");
  const tpl = templates.find((t) => t.key === key) ?? templates[0];
  if (!tpl) return null;
  const vars = { nombre: lead.contact_name, fecha_boda: lead.wedding_date };
  const subject = renderTemplate(tpl.subject, vars);
  const body = renderTemplate(tpl.body, vars);
  return (
    <section className="rounded-xl border bg-card p-5 shadow-soft">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl">{tr("Email de seguimiento")}</h2>
        <SimpleSelect
          label={tr("Plantilla")}
          className="w-56"
          value={tpl.key}
          onChange={setKey}
          options={templates.map((t) => ({ value: t.key, label: t.name }))}
        />
      </div>
      {sent.length > 0 && (
        <ul
          aria-label={tr("Emails enviados automáticamente")}
          className="mb-4 grid gap-1 text-sm text-muted-foreground"
        >
          {sent.map((e) => (
            <li key={e.id}>
              {tr("Enviado automáticamente:")}{" "}
              {templates.find((t) => t.key === e.template)?.name ?? e.template}
              {e.sent_at ? ` · ${formatDateTime(e.sent_at)}` : ""}
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm font-medium">{subject}</p>
      <p className="mt-2 rounded-lg bg-secondary/60 p-4 text-sm whitespace-pre-line text-foreground/80">
        {body}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          variant="outline"
          onClick={async () => {
            await navigator.clipboard.writeText(`${subject}\n\n${body}`);
            toast.success(tr("Texto copiado."));
          }}
        >
          <Copy /> {tr("Copiar texto")}
        </Button>
        {lead.email && (
          <Button asChild variant="outline">
            <a
              href={`mailto:${lead.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}
            >
              <Mail /> {tr("Abrir en mi correo")}
            </a>
          </Button>
        )}
      </div>
    </section>
  );
}
