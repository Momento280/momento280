import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Download,
  File as FileIcon,
  MessageSquare,
  PenLine,
  PenTool,
  Plus,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { designsQuery, meQuery, type Role } from "@/lib/queries";
import { DESIGN_STATUSES, MODIFICATION_STATUSES, labelOf, roleLabel } from "@/lib/labels";
import {
  designFileType,
  extraModificationIds,
  formatDateTime,
  modificationUsage,
} from "@/lib/rules";
import {
  TOO_LARGE,
  downloadMedia,
  mediaFileName,
  removeImages,
  uploadFile,
  useSignedUrls,
} from "@/lib/media";
import { emailNotificationsSoon } from "@/lib/notify-emails";
import { PdfThumbnail, PdfViewer } from "@/components/pdf-viewer";
import { EmptyState, Field, FileButton, MediaImage, Pill, SimpleSelect } from "@/components/bits";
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

type Design = Tables<"designs">;
type Modification = Tables<"design_modifications">;

/** The included modifications belong to the piece (Welcome, Minutas…), whichever version they were asked on. */
const samePiece = (a: Design, b: Design) =>
  a.name.trim().toLowerCase() === b.name.trim().toLowerCase();

function modificationTone(status: string) {
  if (status === "completed") return "green" as const;
  if (status === "rejected") return "red" as const;
  if (status === "pending") return "gold" as const;
  return "neutral" as const;
}

/** The file's own name with its extension; designs stored before names were kept get the piece's name. */
const designFileName = (d: Design) => (d.file_path ? mediaFileName(d.file_path, d.name) : d.name);
const extensionOf = (name: string) => (name.includes(".") ? (name.split(".").pop() ?? "") : "");

/** Files the browser cannot show (Illustrator, Photoshop, video, ZIP…): an icon stands in for them. */
function FileTile({ design, className }: { design: Design; className?: string }) {
  const ext = extensionOf(designFileName(design));
  return (
    <div
      className={`flex flex-col items-center justify-center gap-2 bg-secondary text-muted-foreground ${className ?? ""}`}
      data-testid="design-file"
    >
      {design.file_type === "ai" ? (
        <PenTool className="size-10" aria-hidden />
      ) : (
        <FileIcon className="size-10" aria-hidden />
      )}
      <span className="text-xs tracking-widest uppercase">{ext ? `.${ext}` : tr("Archivo")}</span>
    </div>
  );
}

function tone(status: string) {
  if (status === "aprobado") return "green" as const;
  if (status === "cambios_solicitados") return "red" as const;
  if (status === "en_revision") return "gold" as const;
  return "neutral" as const;
}

export function DesignsSection({ weddingId, role }: { weddingId: string; role: Role }) {
  const qc = useQueryClient();
  const { data } = useQuery(designsQuery(weddingId));
  const [openId, setOpenId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const isAdmin = role === "admin";
  const canUpload = isAdmin || role === "planner";
  const refresh = () => {
    emailNotificationsSoon();
    return qc.invalidateQueries({ queryKey: ["weddings", weddingId, "designs"] });
  };

  if (!data) return <p className="text-sm text-muted-foreground">{tr("Cargando diseños…")}</p>;
  const { designs, comments, modifications } = data;
  const open = designs.find((d) => d.id === openId) ?? null;
  const pieceModifications = (d: Design) => {
    const ids = new Set(designs.filter((x) => samePiece(x, d)).map((x) => x.id));
    return modifications.filter((m) => ids.has(m.design_id));
  };

  return (
    <div className="grid gap-5">
      {canUpload && (
        <div className="flex justify-end">
          <Button variant="gold" onClick={() => setUploading(true)}>
            <Plus /> {tr("Subir diseño")}
          </Button>
        </div>
      )}
      {designs.length === 0 ? (
        <EmptyState
          title={tr("Aún no hay diseños")}
          hint={
            canUpload
              ? tr("Sube la primera propuesta.")
              : tr("Os avisaremos en cuanto subamos la primera propuesta.")
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {designs.map((d) => {
            const count = comments.filter((c) => c.design_id === d.id).length;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setOpenId(d.id)}
                className="group overflow-hidden rounded-xl border bg-card text-left shadow-soft transition-colors hover:border-gold"
              >
                {d.file_type === "ai" || d.file_type === "file" ? (
                  <FileTile design={d} className="aspect-[4/3] w-full" />
                ) : d.file_type === "pdf" ? (
                  <PdfThumbnail
                    path={d.file_path}
                    label={tr("Primera página de {0} versión {1}", { 0: d.name, 1: d.version })}
                    className="aspect-[4/3] w-full"
                  />
                ) : (
                  <MediaImage
                    path={d.file_path}
                    alt={tr("{0} versión {1}", { 0: d.name, 1: d.version })}
                    className="aspect-[4/3] w-full"
                  />
                )}
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-4">
                  <div className="min-w-0">
                    <p className="truncate font-display text-xl">
                      {d.name}{" "}
                      <span className="text-gold-deep">
                        {tr("v")}
                        {d.version}
                      </span>
                    </p>
                    <p className="truncate text-xs text-muted-foreground" data-testid="design-filename">
                      {designFileName(d)}
                    </p>
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <MessageSquare className="size-3" /> {count}{" "}
                      {count === 1 ? tr("comentario") : tr("comentarios")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {modificationUsage(pieceModifications(d)).label}
                    </p>
                  </div>
                  <Pill tone={tone(d.status)}>{labelOf(DESIGN_STATUSES, d.status)}</Pill>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {open && (
        <DesignDialog
          design={open}
          comments={comments.filter((c) => c.design_id === open.id)}
          modifications={pieceModifications(open)}
          versions={designs.filter((x) => samePiece(x, open))}
          role={role}
          onClose={() => setOpenId(null)}
          onChanged={refresh}
        />
      )}
      {canUpload && (
        <UploadDialog
          byTeam={isAdmin}
          weddingId={weddingId}
          names={[...new Set(designs.map((d) => d.name))]}
          open={uploading}
          onOpenChange={setUploading}
          onDone={refresh}
        />
      )}
    </div>
  );
}

function DesignDialog({
  design,
  comments,
  modifications,
  versions,
  role,
  onClose,
  onChanged,
}: {
  design: Design;
  comments: Tables<"design_comments">[];
  modifications: Modification[];
  versions: Design[];
  role: Role;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [text, setText] = useState("");
  const isAdmin = role === "admin";
  const isPdf = design.file_type === "pdf";
  const isFile = design.file_type === "ai" || design.file_type === "file";
  const { data: urls } = useSignedUrls(isPdf && design.file_path ? [design.file_path] : []);
  const pdfUrl = design.file_path ? urls?.[design.file_path] : undefined;
  const download = () => {
    if (!design.file_path) return;
    const ext = extensionOf(designFileName(design));
    downloadMedia(
      design.file_path,
      `${design.name} v${design.version}${ext ? `.${ext}` : ""}`,
    ).catch(() =>
      toast.error(tr("No se ha podido descargar el archivo.")),
    );
  };

  const act = useMutation({
    mutationFn: async (p: { comment?: string; status?: string }) => {
      if (p.comment) {
        const { data: u } = await supabase.auth.getUser();
        const { error } = await supabase.from("design_comments").insert({
          design_id: design.id,
          wedding_id: design.wedding_id,
          author_id: u.user?.id ?? null,
          body: p.comment,
        });
        if (error) throw new Error(error.message);
      }
      if (p.status) {
        const { error } = await supabase.rpc("set_design_status", {
          _design_id: design.id,
          _status: p.status,
        });
        if (error) throw new Error(error.message);
      }
    },
    onSuccess: (_d, p) => {
      setText("");
      if (p.status === "aprobado") toast.success(tr("Diseño aprobado."));
      else if (p.status === "cambios_solicitados") toast.success(tr("Cambios solicitados."));
      onChanged();
    },
    onError: () => toast.error(tr("No se ha podido guardar.")),
  });

  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("designs").delete().eq("id", design.id);
      if (error) throw new Error(error.message);
      if (design.file_path) await removeImages([design.file_path]);
    },
    onSuccess: () => {
      onChanged();
      onClose();
    },
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="font-display text-3xl">
            {design.name}{" "}
            <span className="text-gold-deep">
              {tr("v")}
              {design.version}
            </span>
          </DialogTitle>
          <DialogDescription>
            {tr("Subido el")} {formatDateTime(design.created_at)} · {designFileName(design)}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="grid min-w-0 content-start gap-3">
            {isFile ? (
              <div className="grid gap-2">
                <FileTile design={design} className="aspect-[4/3] w-full rounded-lg" />
                <p className="text-sm text-muted-foreground">
                  {tr("Este tipo de archivo no se puede ver aquí. Descargadlo para abrirlo.")}
                </p>
              </div>
            ) : isPdf ? (
              pdfUrl ? (
                <PdfViewer url={pdfUrl} />
              ) : (
                <p className="rounded-lg bg-secondary p-10 text-center text-sm text-muted-foreground">
                  {tr("Abriendo PDF…")}
                </p>
              )
            ) : (
              <MediaImage
                path={design.file_path}
                alt={tr("{0} versión {1}", { 0: design.name, 1: design.version })}
                className="max-h-[60vh] w-full rounded-lg object-contain bg-secondary"
              />
            )}
            {design.file_path && (
              <Button variant="outline" className="justify-self-start" onClick={download}>
                <Download /> {tr("Descargar")}{" "}
                {isPdf ? tr("PDF") : isFile ? tr("archivo") : tr("imagen")}
              </Button>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin ? (
                <SimpleSelect
                  label={tr("Estado del diseño")}
                  className="w-52"
                  value={design.status}
                  onChange={(status) => act.mutate({ status })}
                  options={DESIGN_STATUSES}
                />
              ) : (
                <Pill tone={tone(design.status)}>{labelOf(DESIGN_STATUSES, design.status)}</Pill>
              )}
              {isAdmin && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={tr("Eliminar diseño")}
                  onClick={() => remove.mutate()}
                >
                  <Trash2 />
                </Button>
              )}
            </div>
            <Modifications
              design={design}
              modifications={modifications}
              versions={versions}
              role={role}
              onChanged={onChanged}
            />
            <h3 className="eyebrow">{tr("Comentarios")}</h3>
            <ul className="grid gap-3">
              {comments.length === 0 && (
                <li className="text-sm text-muted-foreground">
                  {tr("Todavía no hay comentarios.")}
                </li>
              )}
              {comments.map((c) => (
                <li
                  key={c.id}
                  className={
                    c.author_role === "admin"
                      ? "rounded-lg bg-gold-soft p-3"
                      : "rounded-lg bg-secondary p-3"
                  }
                >
                  <p className="text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">
                      {c.author_name ?? tr("Usuario")}
                    </span>
                    {c.author_role ? ` · ${roleLabel(c.author_role)}` : ""} ·{" "}
                    {formatDateTime(c.created_at)}
                  </p>
                  <p className="mt-1 text-sm whitespace-pre-line">{c.body}</p>
                </li>
              ))}
            </ul>
            <Field label={isAdmin ? tr("Responder") : tr("Vuestro comentario")}>
              <Textarea
                aria-label={tr("Comentario")}
                rows={3}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={isAdmin ? "" : tr("Dudas o comentarios sobre el diseño…")}
              />
            </Field>
            <DialogFooter className="flex-col gap-2 sm:flex-col sm:space-x-0">
              {isAdmin ? (
                <Button
                  disabled={!text.trim() || act.isPending}
                  onClick={() => act.mutate({ comment: text.trim() })}
                >
                  <MessageSquare /> {tr("Enviar comentario")}
                </Button>
              ) : (
                <>
                  <Button
                    variant="gold"
                    size="xl"
                    disabled={act.isPending || design.status === "aprobado"}
                    onClick={() =>
                      act.mutate({
                        status: "aprobado",
                        ...(text.trim() ? { comment: text.trim() } : {}),
                      })
                    }
                  >
                    <Check /> {tr("Aprobar diseño")}
                  </Button>
                  <Button
                    variant="outline"
                    disabled={!text.trim() || act.isPending}
                    onClick={() => act.mutate({ comment: text.trim() })}
                  >
                    <MessageSquare /> {tr("Enviar comentario")}
                  </Button>
                </>
              )}
            </DialogFooter>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Requests to change a design: who asked what, how it is going, and how many of the included ones are used. */
function Modifications({
  design,
  modifications,
  versions,
  role,
  onChanged,
}: {
  design: Design;
  modifications: Modification[];
  versions: Design[];
  role: Role;
  onChanged: () => void;
}) {
  const { data: me } = useQuery(meQuery);
  const isAdmin = role === "admin";
  const [asking, setAsking] = useState(false);
  const [text, setText] = useState("");
  const usage = modificationUsage(modifications);
  const extras = extraModificationIds(modifications);
  const fail = () => toast.error(tr("No se ha podido guardar."));

  const request = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("design_modifications").insert({
        design_id: design.id,
        wedding_id: design.wedding_id,
        requested_by: me?.id ?? null,
        description: text.trim(),
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success(tr("Modificación solicitada. El equipo ha sido avisado."));
      setText("");
      setAsking(false);
      onChanged();
    },
    onError: fail,
  });
  const setStatus = useMutation({
    mutationFn: async (p: { id: string; status: string }) => {
      const { error } = await supabase
        .from("design_modifications")
        .update({ status: p.status })
        .eq("id", p.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: onChanged,
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("design_modifications").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: onChanged,
    onError: () => toast.error(tr("No se ha podido eliminar la solicitud.")),
  });

  return (
    <section aria-label={tr("Modificaciones")} className="grid gap-3 rounded-lg border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="eyebrow">{tr("Modificaciones")}</h3>
        <Pill tone={usage.extra > 0 ? "red" : "neutral"}>
          <span data-testid="modifications-used">{usage.label}</span>
        </Pill>
      </div>
      {modifications.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {tr("Todavía no se ha pedido ninguna modificación.")}
        </p>
      ) : (
        <ul className="grid gap-2">
          {modifications.map((m) => {
            const version = versions.find((v) => v.id === m.design_id)?.version;
            const canDelete = isAdmin || (m.requested_by === me?.id && m.status === "pending");
            return (
              <li
                key={m.id}
                className="grid gap-2 rounded-lg bg-secondary/60 p-3"
                data-testid="modification"
              >
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                  <div className="min-w-0">
                    <p className="text-sm whitespace-pre-line">{m.description}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {m.requested_by_name ?? tr("Usuario")} · {formatDateTime(m.created_at)}
                      {versions.length > 1 && version ? tr(" · v{0}", { 0: version }) : ""}
                    </p>
                  </div>
                  {canDelete && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label={tr("Eliminar solicitud")}
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(m.id)}
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isAdmin ? (
                    <SimpleSelect
                      label={tr("Estado de la modificación")}
                      className="h-8 w-40"
                      value={m.status}
                      onChange={(status) => setStatus.mutate({ id: m.id, status })}
                      options={MODIFICATION_STATUSES}
                    />
                  ) : (
                    <Pill tone={modificationTone(m.status)}>
                      {labelOf(MODIFICATION_STATUSES, m.status)}
                    </Pill>
                  )}
                  {extras.has(m.id) && <Pill tone="red">{tr("Adicional (con sobrecoste)")}</Pill>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {!isAdmin &&
        (asking ? (
          <div className="grid gap-2">
            {usage.nextIsExtra && (
              <p
                className="flex items-center gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm font-medium"
                role="alert"
              >
                <TriangleAlert className="size-4 shrink-0" aria-hidden />{" "}
                {tr("Modificación adicional (con sobrecoste)")}
              </p>
            )}
            <Textarea
              aria-label={tr("Descripción de la modificación")}
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={tr("Contadnos qué hay que cambiar…")}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={!text.trim() || !me || request.isPending}
                onClick={() => request.mutate()}
              >
                {tr("Enviar solicitud")}
              </Button>
              <Button variant="ghost" onClick={() => setAsking(false)}>
                {tr("Cancelar")}
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="outline" size="xl" onClick={() => setAsking(true)}>
            <PenLine /> {tr("Solicitar modificación")}
          </Button>
        ))}
    </section>
  );
}

function UploadDialog({
  byTeam,
  weddingId,
  names,
  open,
  onOpenChange,
  onDone,
}: {
  byTeam: boolean;
  weddingId: string;
  names: string[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onDone: () => void;
}) {
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const save = useMutation({
    mutationFn: async () => {
      if (!file) return;
      const file_type = designFileType(file.name, file.type);
      setProgress(null);
      const file_path = await uploadFile(`weddings/${weddingId}/designs`, file, setProgress);
      const { error } = await supabase
        .from("designs")
        .insert({ wedding_id: weddingId, name: name.trim(), file_path, file_type });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success(
        byTeam
          ? tr("Diseño subido. Planner y novios han sido avisados.")
          : tr("Diseño subido. El equipo y los novios han sido avisados."),
      );
      setName("");
      setFile(null);
      onOpenChange(false);
      onDone();
    },
    onError: (e) =>
      toast.error(
        e.message === TOO_LARGE
          ? tr("El archivo es demasiado grande para subirlo.")
          : tr("No se ha podido subir el diseño."),
      ),
    onSettled: () => setProgress(null),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{tr("Subir diseño")}</DialogTitle>
          <DialogDescription>
            {tr("Si ya existe una pieza con el mismo nombre, se guarda como nueva versión.")}{" "}
            {tr("Se admite cualquier tipo de archivo.")}
          </DialogDescription>
        </DialogHeader>
        <Field label={tr("Pieza")}>
          <Input
            aria-label={tr("Pieza")}
            list="design-names"
            placeholder={tr("Welcome, Seating plan, Minutas…")}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <datalist id="design-names">
            {names.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </Field>
        <div className="flex items-center gap-3">
          <FileButton
            label={tr("Elegir archivo")}
            accept="*/*"
            disabled={save.isPending}
            onFiles={(f) => setFile(f[0] ?? null)}
          />
          {file && <span className="truncate text-sm text-muted-foreground">{file.name}</span>}
        </div>
        <DialogFooter>
          <Button
            variant="gold"
            disabled={!name.trim() || !file || save.isPending}
            onClick={() => save.mutate()}
          >
            {!save.isPending
              ? tr("Subir")
              : progress === null
                ? tr("Subiendo…")
                : tr("Subiendo… {0} %", { 0: Math.round(progress * 100) })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
