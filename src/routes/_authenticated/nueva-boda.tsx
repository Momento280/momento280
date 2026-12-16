import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Briefing } from "@/lib/briefing";
import { BRIEFING_STYLES } from "@/lib/labels";
import { uploadFile, uploadImage } from "@/lib/media";
import { emailNotificationsSoon } from "@/lib/notify-emails";
import { meQuery } from "@/lib/queries";
import { Field, FileButton, PageHeader, SimpleSelect } from "@/components/bits";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { tr } from "@/lib/i18n";

// Planners ask for a wedding themselves; the team creates theirs from Bodas.
export const Route = createFileRoute("/_authenticated/nueva-boda")({
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(meQuery);
    if (me?.role !== "planner") throw redirect({ to: "/inicio" });
  },
  head: () => ({
    meta: [
      { title: tr("Nueva boda · Momento280") },
      { name: "description", content: tr("Crea una boda con su briefing para pedir presupuesto.") },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: NewWeddingPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

type PieceKey = keyof Briefing["pieces"];
const NO_STYLE = "none";
const isPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);

function NewWeddingPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [basic, setBasic] = useState({ name: "", date: "", venue: "", guests: "" });
  const [style, setStyle] = useState({ style: NO_STYLE, notes: "", palette: "" });
  const [on, setOn] = useState<Record<PieceKey, boolean>>({
    welcome: false,
    seating: false,
    minutas: false,
    meseros: false,
    bar: false,
    otros: false,
  });
  const [detail, setDetail] = useState({
    measures: "",
    support: "",
    format: "",
    tables: "",
    guests: "",
    languages: "",
    other: "",
  });
  const [notes, setNotes] = useState("");
  const [references, setReferences] = useState<File[]>([]);
  const [attachments, setAttachments] = useState<File[]>([]);

  const create = useMutation({
    mutationFn: async () => {
      const pieces: Briefing["pieces"] = {};
      if (on.welcome) pieces.welcome = { measures: detail.measures, support: detail.support };
      if (on.seating) pieces.seating = { format: detail.format, tables: detail.tables };
      if (on.minutas) pieces.minutas = { guests: detail.guests, languages: detail.languages };
      if (on.meseros) pieces.meseros = {};
      if (on.bar) pieces.bar = {};
      if (on.otros) pieces.otros = { text: detail.other };
      const { data: id, error } = await supabase.rpc("create_wedding_request", {
        _name: basic.name.trim(),
        _wedding_date: basic.date,
        _venue: basic.venue.trim(),
        // The database function accepts no guest count; the generated type does not say so.
        _guests: (basic.guests ? Number(basic.guests) : null) as number,
        _briefing: {
          style: style.style === NO_STYLE ? "" : style.style,
          style_notes: style.notes.trim(),
          palette: style.palette.trim(),
          pieces,
        },
        _planner_notes: notes.trim(),
      });
      if (error || !id) throw new Error(error?.message ?? "sin boda");

      // The wedding exists from here on: a file that fails is reported, not fatal.
      const moodboardFolder = `weddings/${id}/moodboard`;
      const [refs, files] = await Promise.all([
        Promise.allSettled(
          references.map((f) =>
            isPdf(f) ? uploadFile(moodboardFolder, f) : uploadImage(moodboardFolder, f),
          ),
        ),
        Promise.allSettled(attachments.map((f) => uploadFile(`weddings/${id}/briefing`, f))),
      ]);
      const paths = (list: PromiseSettledResult<string>[]) =>
        list.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
      let failed = [...refs, ...files].filter((r) => r.status === "rejected").length;
      if (paths(refs).length + paths(files).length > 0) {
        const linked = await supabase.rpc("add_briefing_files", {
          _wedding_id: id,
          _moodboard: paths(refs),
          _files: paths(files),
        });
        if (linked.error) failed = references.length + attachments.length;
      }
      return { id, failed };
    },
    onSuccess: async ({ id, failed }) => {
      emailNotificationsSoon();
      await qc.invalidateQueries({ queryKey: ["weddings"] });
      if (failed > 0)
        toast.warning(
          tr(
            "Boda creada, pero {0} archivo(s) no se han podido subir. Avisa al equipo para que los añada.",
            { 0: failed },
          ),
        );
      else toast.success(tr("Boda creada. Hemos avisado al equipo para preparar el presupuesto."));
      await navigate({ to: "/bodas/$bodaId", params: { bodaId: id } });
    },
    onError: () => toast.error(tr("No se ha podido crear la boda.")),
  });

  const piece = (key: PieceKey, label: string, children?: ReactNode) => (
    <li className="rounded-lg border p-3">
      <label className="flex items-center gap-3 font-medium">
        <Checkbox
          aria-label={label}
          checked={on[key]}
          onCheckedChange={(v) => setOn({ ...on, [key]: v === true })}
        />
        {label}
      </label>
      {on[key] && children && <div className="mt-3 grid gap-3 sm:grid-cols-2">{children}</div>}
    </li>
  );
  const text = (key: keyof typeof detail, label: string, placeholder: string) => (
    <Field label={label}>
      <Input
        aria-label={label}
        placeholder={placeholder}
        value={detail[key]}
        onChange={(e) => setDetail({ ...detail, [key]: e.target.value })}
      />
    </Field>
  );

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        to="/mis-bodas"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> {tr("Mis bodas")}
      </Link>
      <PageHeader eyebrow={tr("Wedding planner")} title={tr("Nueva boda")} />
      <p className="-mt-3 mb-6 text-muted-foreground">
        {tr(
          "Cuéntanos la boda y lo que necesitas. El equipo de Momento280 recibirá el briefing y preparará el presupuesto.",
        )}
      </p>
      <div className="grid gap-6">
        <Card title={tr("Datos básicos")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tr("Nombres de los novios")} className="sm:col-span-2">
              <Input
                aria-label={tr("Nombres de los novios")}
                placeholder={tr("Laura y Carlos")}
                value={basic.name}
                onChange={(e) => setBasic({ ...basic, name: e.target.value })}
              />
            </Field>
            <Field label={tr("Fecha de la boda")}>
              <Input
                aria-label={tr("Fecha de la boda")}
                type="date"
                value={basic.date}
                onChange={(e) => setBasic({ ...basic, date: e.target.value })}
              />
            </Field>
            <Field label={tr("Nº aproximado de invitados")}>
              <Input
                aria-label={tr("Nº aproximado de invitados")}
                type="number"
                min={0}
                value={basic.guests}
                onChange={(e) => setBasic({ ...basic, guests: e.target.value })}
              />
            </Field>
            <Field label={tr("Finca / espacio")} className="sm:col-span-2">
              <Input
                aria-label={tr("Finca / espacio")}
                value={basic.venue}
                onChange={(e) => setBasic({ ...basic, venue: e.target.value })}
              />
            </Field>
          </div>
        </Card>

        <Card title={tr("Moodboard y estilo")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tr("Estilo")}>
              <SimpleSelect
                label={tr("Estilo")}
                value={style.style}
                onChange={(s) => setStyle({ ...style, style: s })}
                options={[{ value: NO_STYLE, label: tr("Sin especificar") }, ...BRIEFING_STYLES]}
              />
            </Field>
            <Field label={tr("Paleta de colores")}>
              <Input
                aria-label={tr("Paleta de colores")}
                placeholder={tr("Verde salvia, blanco roto y dorado")}
                value={style.palette}
                onChange={(e) => setStyle({ ...style, palette: e.target.value })}
              />
            </Field>
            <Field label={tr("Notas de estilo")} className="sm:col-span-2">
              <Textarea
                aria-label={tr("Notas de estilo")}
                rows={3}
                value={style.notes}
                onChange={(e) => setStyle({ ...style, notes: e.target.value })}
              />
            </Field>
          </div>
          <Files
            hint={tr("Imágenes de referencia (también PDF). Se guardan en el moodboard de la boda.")}
            label={tr("Añadir imágenes de referencia")}
            accept="image/*,application/pdf,.pdf"
            files={references}
            onChange={setReferences}
          />
        </Card>

        <Card title={tr("Piezas que necesitas")}>
          <ul className="grid gap-2">
            {piece(
              "welcome",
              tr("Welcome sign"),
              <>
                {text("measures", tr("Medidas"), "60 × 90 cm")}
                {text("support", tr("Tipo de soporte"), tr("Caballete de madera"))}
              </>,
            )}
            {piece(
              "seating",
              tr("Seating plan"),
              <>
                {text("format", tr("Formato"), tr("Panel, espejo, tarjetas…"))}
                {text("tables", tr("Nº de mesas aprox."), "14")}
              </>,
            )}
            {piece(
              "minutas",
              tr("Minutas"),
              <>
                {text("guests", tr("Nº de invitados"), "120")}
                {text("languages", tr("Idiomas"), tr("Español e inglés"))}
              </>,
            )}
            {piece("meseros", tr("Meseros / números de mesa"))}
            {piece("bar", tr("Cartel barra libre / bar"))}
            {piece(
              "otros",
              tr("Otros"),
              <div className="sm:col-span-2">
                <Textarea
                  aria-label={tr("Otras piezas")}
                  rows={2}
                  placeholder={tr("Cuéntanos qué más necesitas")}
                  value={detail.other}
                  onChange={(e) => setDetail({ ...detail, other: e.target.value })}
                />
              </div>,
            )}
          </ul>
        </Card>

        <Card title={tr("Archivos adjuntos")}>
          <Files
            hint={tr(
              "Logos, monogramas, tipografías o el listado de invitados (imágenes, PDF, AI, Excel, CSV, Word, fuentes o ZIP, hasta 25 MB cada uno).",
            )}
            label={tr("Añadir archivos")}
            accept="image/*,.pdf,.ai,.xlsx,.xls,.csv,.doc,.docx,.txt,.ttf,.otf,.woff,.woff2,.zip"
            files={attachments}
            onChange={setAttachments}
          />
        </Card>

        <Card title={tr("Notas o peticiones adicionales")}>
          <Textarea
            aria-label={tr("Notas o peticiones adicionales")}
            rows={5}
            placeholder={tr(
              "Escribe aquí cualquier detalle adicional, peticiones especiales o referencias que quieras compartir con el equipo...",
            )}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Card>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <p className="text-sm text-muted-foreground">
            {tr("La boda se crea como «Presupuesto solicitado».")}
          </p>
          <Button
            variant="gold"
            disabled={!basic.name.trim() || !basic.date || create.isPending}
            onClick={() => create.mutate()}
          >
            {create.isPending ? tr("Creando boda…") : tr("Crear boda y pedir presupuesto")}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-5 shadow-soft">
      <h2 className="mb-4 text-2xl">{title}</h2>
      {children}
    </section>
  );
}

function Files({
  hint,
  label,
  accept,
  files,
  onChange,
}: {
  hint: string;
  label: string;
  accept: string;
  files: File[];
  onChange: (files: File[]) => void;
}) {
  return (
    <div className="mt-4 grid gap-3">
      <p className="text-sm text-muted-foreground">{hint}</p>
      {files.length > 0 && (
        <ul className="grid gap-1.5">
          {files.map((f, index) => (
            <li
              key={`${f.name}-${index}`}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg bg-secondary/50 px-3 py-1.5 text-sm"
            >
              <span className="truncate">{f.name}</span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={tr("Quitar {0}", { 0: f.name })}
                onClick={() => onChange(files.filter((_, i) => i !== index))}
              >
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div>
        <FileButton
          label={label}
          multiple
          accept={accept}
          onFiles={(added) => onChange([...files, ...added])}
        />
      </div>
    </div>
  );
}
