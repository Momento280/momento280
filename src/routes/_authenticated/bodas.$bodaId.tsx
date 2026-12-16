import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, CalendarHeart, Trash2, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import {
  meQuery,
  usersQuery,
  weddingClientsQuery,
  weddingNotesQuery,
  weddingQuery,
  type Wedding,
} from "@/lib/queries";
import { WEDDING_STATUSES, labelOf } from "@/lib/labels";
import { daysUntil, deletionConfirmed, formatDate } from "@/lib/rules";
import { listFolder, removeImages } from "@/lib/media";
import { Field, Pill, SimpleSelect } from "@/components/bits";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { BriefingCard } from "@/components/wedding/briefing-card";
import { BudgetTab } from "@/components/wedding/budget-tab";
import { CouplePhotoEditor } from "@/components/wedding/couple-photo";
import { WeddingCover } from "@/components/wedding/wedding-cover";
import { CostsTab } from "@/components/wedding/costs-tab";
import { DesignsSection } from "@/components/wedding/designs-section";
import { Moodboard } from "@/components/wedding/moodboard";
import { SeatingSection } from "@/components/wedding/seating-section";
import { UpcomingAppointments } from "@/components/wedding/upcoming-appointments";
import { emailNotificationsSoon } from "@/lib/notify-emails";
import { StatusSteps } from "@/components/wedding/status-steps";
import { SuppliersTab } from "@/components/wedding/suppliers-tab";
import { TimelineSection } from "@/components/wedding/timeline-section";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { tr } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/bodas/$bodaId")({
  validateSearch: z.object({ tab: z.string().optional() }),
  loader: async ({ context, params }) => {
    const wedding = await context.queryClient.ensureQueryData(weddingQuery(params.bodaId));
    if (!wedding) throw notFound();
  },
  head: () => ({ meta: [{ title: "Boda · Momento280" }, { name: "robots", content: "noindex" }] }),
  component: WeddingPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function WeddingPage() {
  const { bodaId } = Route.useParams();
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: wedding } = useSuspenseQuery(weddingQuery(bodaId));
  const { data: me } = useSuspenseQuery(meQuery);
  if (!wedding || !me?.role) return <RouteNotFound />;
  const isAdmin = me.role === "admin";
  const left = daysUntil(wedding.wedding_date);
  const tabs = [
    { value: "resumen", label: tr("Resumen") },
    { value: "presupuesto", label: tr("Presupuesto") },
    ...(isAdmin ? [{ value: "costes", label: tr("Costes") }] : []),
    { value: "disenos", label: tr("Diseños") },
    { value: "seating", label: tr("Seating") },
    ...(isAdmin ? [{ value: "proveedores", label: tr("Proveedores") }] : []),
    { value: "timeline", label: tr("Timeline") },
  ];
  const active = tabs.some((t) => t.value === tab) ? (tab ?? "resumen") : "resumen";

  return (
    <div>
      {isAdmin ? (
        <Link
          to="/bodas"
          className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> {tr("Bodas")}
        </Link>
      ) : (
        <Link
          to="/mis-bodas"
          className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> {tr("Mis bodas")}
        </Link>
      )}
      {isAdmin ? (
        <div className="mb-6 flex items-center gap-4 sm:gap-5">
          <CouplePhotoEditor wedding={wedding} />
          <div className="min-w-0">
            <p className="eyebrow mb-1">{labelOf(WEDDING_STATUSES, wedding.status)}</p>
            <h1 className="text-4xl sm:text-5xl">{wedding.name}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <CalendarHeart className="size-4" /> {formatDate(wedding.wedding_date)}
              </span>
              <span className="flex items-center gap-1.5">
                <Users className="size-4" /> {wedding.guests ?? "—"} {tr("invitados")}
              </span>
              {left >= 0 && (
                <Pill tone="gold">
                  {tr("Faltan")} {left} {tr("días")}
                </Pill>
              )}
            </div>
          </div>
        </div>
      ) : (
        <WeddingCover wedding={wedding} canEdit={me.role === "planner"} />
      )}

      <Tabs
        value={active}
        onValueChange={(v) => navigate({ to: ".", search: { tab: v }, replace: true })}
      >
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <TabsList className={isAdmin ? "h-auto" : "h-auto gap-1 p-1.5"}>
            {tabs.map((t) => (
              <TabsTrigger
                key={t.value}
                value={t.value}
                className={isAdmin ? "px-4 py-2" : "px-5 py-3 text-base"}
              >
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent value="resumen" className="mt-6">
          <Summary wedding={wedding} isAdmin={isAdmin} isStaff={me.role !== "cliente"} />
        </TabsContent>
        <TabsContent value="presupuesto" className="mt-6">
          <BudgetTab
            weddingId={wedding.id}
            wedding={wedding}
            canEdit={isAdmin}
            canStrike={me.role === "planner"}
            canChangeQuantity={me.role === "planner"}
          />
        </TabsContent>
        {isAdmin && (
          <TabsContent value="costes" className="mt-6">
            <CostsTab weddingId={wedding.id} />
          </TabsContent>
        )}
        <TabsContent value="disenos" className="mt-6">
          <DesignsSection weddingId={wedding.id} role={me.role} />
        </TabsContent>
        <TabsContent value="seating" className="mt-6">
          <SeatingSection
            weddingId={wedding.id}
            weddingDate={wedding.wedding_date}
            weddingName={wedding.name}
            role={me.role}
            showHistory
          />
        </TabsContent>
        {isAdmin && (
          <TabsContent value="proveedores" className="mt-6">
            <SuppliersTab weddingId={wedding.id} />
          </TabsContent>
        )}
        <TabsContent value="timeline" className="mt-6">
          <TimelineSection
            weddingId={wedding.id}
            weddingDate={wedding.wedding_date}
            canEdit={isAdmin}
            showLogistics
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Summary({
  wedding,
  isAdmin,
  isStaff,
}: {
  wedding: Wedding;
  isAdmin: boolean;
  isStaff: boolean;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="grid content-start gap-6">
        <section className="rounded-xl border bg-card p-5 shadow-soft">
          <h2 className="mb-5 text-2xl">{tr("Estado del proyecto")}</h2>
          <StatusSteps status={wedding.status} />
        </section>
        {isStaff && <BriefingCard wedding={wedding} />}
        <UpcomingAppointments weddingId={wedding.id} showEmpty={isAdmin} />
        <section className="rounded-xl border bg-card p-5 shadow-soft">
          <h2 className="mb-4 text-2xl">{tr("Moodboard")}</h2>
          <Moodboard wedding={wedding} canEdit={isAdmin} />
        </section>
      </div>
      {isAdmin && <AdminPanel wedding={wedding} />}
    </div>
  );
}

function AdminPanel({ wedding }: { wedding: Wedding }) {
  const qc = useQueryClient();
  const { data: users = [] } = useQuery(usersQuery);
  const { data: clients = [] } = useQuery(weddingClientsQuery(wedding.id));
  const { data: notes } = useQuery(weddingNotesQuery(wedding.id));
  const [form, setForm] = useState({
    name: wedding.name,
    date: wedding.wedding_date,
    guests: wedding.guests != null ? String(wedding.guests) : "",
    status: wedding.status,
    planner: wedding.planner_id ?? "none",
  });
  const planners = users.filter((u) => u.role === "planner");
  const couples = users.filter((u) => u.role === "cliente");
  const fail = () => toast.error(tr("No se ha podido guardar."));

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("weddings")
        .update({
          name: form.name.trim(),
          wedding_date: form.date,
          guests: form.guests ? Number(form.guests) : null,
          status: form.status,
          planner_id: form.planner === "none" ? null : form.planner,
        })
        .eq("id", wedding.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success(tr("Boda guardada."));
      emailNotificationsSoon();
      void qc.invalidateQueries({ queryKey: ["weddings"] });
    },
    onError: fail,
  });
  const toggleClient = useMutation({
    mutationFn: async (p: { user_id: string; on: boolean }) => {
      const res = p.on
        ? await supabase
            .from("wedding_clients")
            .insert({ wedding_id: wedding.id, user_id: p.user_id })
        : await supabase
            .from("wedding_clients")
            .delete()
            .eq("wedding_id", wedding.id)
            .eq("user_id", p.user_id);
      if (res.error) throw new Error(res.error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["weddings", wedding.id, "clients"] }),
    onError: fail,
  });
  const saveNotes = useMutation({
    mutationFn: async (text: string) => {
      const { error } = await supabase
        .from("wedding_notes")
        .upsert({ wedding_id: wedding.id, notes: text, updated_at: new Date().toISOString() });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success(tr("Notas guardadas."));
      void qc.invalidateQueries({ queryKey: ["weddings", wedding.id, "notes"] });
    },
    onError: fail,
  });

  return (
    <div className="grid content-start gap-6">
      <section className="rounded-xl border bg-card p-5 shadow-soft">
        <h2 className="mb-4 text-2xl">{tr("Datos de la boda")}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={tr("Nombre")} className="sm:col-span-2">
            <Input
              aria-label={tr("Nombre de la boda")}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </Field>
          <Field label={tr("Fecha")}>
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
          <Field label={tr("Estado")}>
            <SimpleSelect
              label={tr("Estado de la boda")}
              value={form.status}
              onChange={(status) => setForm({ ...form, status })}
              options={WEDDING_STATUSES}
            />
          </Field>
          <Field label={tr("Wedding planner")}>
            <SimpleSelect
              label={tr("Wedding planner")}
              value={form.planner}
              onChange={(planner) => setForm({ ...form, planner })}
              options={[
                { value: "none", label: tr("Sin planner") },
                ...planners.map((p) => ({ value: p.id, label: p.full_name })),
              ]}
            />
          </Field>
        </div>
        <div className="mt-4 flex justify-end">
          <Button
            disabled={!form.name.trim() || !form.date || save.isPending}
            onClick={() => save.mutate()}
          >
            {tr("Guardar cambios")}
          </Button>
        </div>
      </section>

      <section className="rounded-xl border bg-card p-5 shadow-soft">
        <h2 className="mb-3 text-2xl">{tr("Novios con acceso")}</h2>
        {couples.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {tr("Crea primero una cuenta de novios en Usuarios.")}
          </p>
        )}
        <ul className="grid gap-2.5">
          {couples.map((c) => {
            const on = clients.some((x) => x.user_id === c.id);
            return (
              <li key={c.id}>
                <label className="flex items-center gap-3 text-sm">
                  <Checkbox
                    checked={on}
                    onCheckedChange={(v) => toggleClient.mutate({ user_id: c.id, on: v === true })}
                  />
                  <span>
                    {c.full_name} <span className="text-muted-foreground">· {c.email}</span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="rounded-xl border bg-card p-5 shadow-soft">
        <h2 className="mb-1 text-2xl">{tr("Notas internas")}</h2>
        <p className="mb-3 text-xs text-muted-foreground">
          {tr("Solo visibles para el equipo de Momento280.")}
        </p>
        <NotesEditor
          key={notes?.notes ?? "empty"}
          initial={notes?.notes ?? ""}
          onSave={(t) => saveNotes.mutate(t)}
        />
      </section>

      <DeleteWedding wedding={wedding} />
    </div>
  );
}

function NotesEditor({ initial, onSave }: { initial: string; onSave: (t: string) => void }) {
  const [text, setText] = useState(initial);
  return (
    <div className="grid gap-3">
      <Textarea
        aria-label={tr("Notas internas")}
        rows={4}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="flex justify-end">
        <Button variant="outline" disabled={text === initial} onClick={() => onSave(text)}>
          {tr("Guardar notas")}
        </Button>
      </div>
    </div>
  );
}

function DeleteWedding({ wedding }: { wedding: Wedding }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const remove = useMutation({
    mutationFn: async () => {
      const files = await listFolder(`weddings/${wedding.id}`).catch(() => []);
      const { error } = await supabase.rpc("delete_wedding", { _wedding_id: wedding.id });
      if (error) throw new Error(error.message);
      await removeImages(files).catch(() => undefined);
    },
    onSuccess: async () => {
      toast.success(tr("Boda de {0} eliminada.", { 0: wedding.name }));
      await navigate({ to: "/bodas" });
      qc.removeQueries({ queryKey: ["weddings", wedding.id] });
      void qc.invalidateQueries();
    },
    onError: () => toast.error(tr("No se ha podido eliminar la boda.")),
  });

  return (
    <section className="rounded-xl border border-destructive/30 bg-card p-5 shadow-soft">
      <h2 className="mb-1 text-2xl">{tr("Eliminar boda")}</h2>
      <p className="mb-3 text-sm text-muted-foreground">
        {tr("Borra la boda y todo lo que contiene. No se puede deshacer.")}
      </p>
      <Button variant="destructive" onClick={() => setOpen(true)}>
        <Trash2 /> {tr("Eliminar boda")}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (remove.isPending) return;
          setOpen(o);
          setTyped("");
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">{tr("Eliminar boda")}</DialogTitle>
            <DialogDescription>
              {tr("¿Estás seguro de que quieres eliminar la boda de")} {wedding.name}
              {tr(
                "? Se eliminarán también todos los datos asociados: presupuesto, diseños, invitados, seating, costes y notificaciones. Esta acción no se puede deshacer.",
              )}
            </DialogDescription>
          </DialogHeader>
          <Field label={tr("Escribe «{0}» para confirmar", { 0: wedding.name })}>
            <Input
              aria-label={tr("Nombre de la boda para confirmar")}
              autoComplete="off"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
          </Field>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={remove.isPending} onClick={() => setOpen(false)}>
              {tr("Cancelar")}
            </Button>
            <Button
              variant="destructive"
              disabled={!deletionConfirmed(typed, wedding.name) || remove.isPending}
              onClick={() => remove.mutate()}
            >
              <Trash2 /> {tr("Eliminar definitivamente")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
