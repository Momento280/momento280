import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Download, FileText, MessageSquare, PenLine, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { designsQuery, type Role } from "@/lib/queries";
import { DESIGN_STATUSES, ROLE_LABELS, labelOf } from "@/lib/labels";
import { formatDateTime } from "@/lib/rules";
import { downloadMedia, removeImages, uploadImage, useSignedUrls } from "@/lib/media";
import { emailNotificationsSoon } from "@/lib/notify-emails";
import { PdfViewer } from "@/components/pdf-viewer";
import { EmptyState, Field, FileButton, MediaImage, Pill, SimpleSelect } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type Design = Tables<"designs">;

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
  const refresh = () => {
    emailNotificationsSoon();
    return qc.invalidateQueries({ queryKey: ["weddings", weddingId, "designs"] });
  };

  if (!data) return <p className="text-sm text-muted-foreground">Cargando diseños…</p>;
  const { designs, comments } = data;
  const open = designs.find((d) => d.id === openId) ?? null;

  return (
    <div className="grid gap-5">
      {isAdmin && (
        <div className="flex justify-end">
          <Button variant="gold" onClick={() => setUploading(true)}>
            <Plus /> Subir diseño
          </Button>
        </div>
      )}
      {designs.length === 0 ? (
        <EmptyState title="Aún no hay diseños" hint={isAdmin ? "Sube la primera propuesta." : "Os avisaremos en cuanto subamos la primera propuesta."} />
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
                {d.file_type === "pdf" ? (
                  <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 bg-secondary text-muted-foreground">
                    <FileText className="size-10" />
                    <span className="text-xs tracking-widest uppercase">PDF</span>
                  </div>
                ) : (
                  <MediaImage path={d.file_path} alt={`${d.name} versión ${d.version}`} className="aspect-[4/3] w-full" />
                )}
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-4">
                  <div className="min-w-0">
                    <p className="truncate font-display text-xl">
                      {d.name} <span className="text-gold-deep">v{d.version}</span>
                    </p>
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <MessageSquare className="size-3" /> {count} {count === 1 ? "comentario" : "comentarios"}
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
          role={role}
          onClose={() => setOpenId(null)}
          onChanged={refresh}
        />
      )}
      {isAdmin && <UploadDialog weddingId={weddingId} names={[...new Set(designs.map((d) => d.name))]} open={uploading} onOpenChange={setUploading} onDone={refresh} />}
    </div>
  );
}

function DesignDialog({
  design,
  comments,
  role,
  onClose,
  onChanged,
}: {
  design: Design;
  comments: Tables<"design_comments">[];
  role: Role;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [text, setText] = useState("");
  const isAdmin = role === "admin";
  const isPdf = design.file_type === "pdf";
  const { data: urls } = useSignedUrls(isPdf && design.file_path ? [design.file_path] : []);
  const pdfUrl = design.file_path ? urls?.[design.file_path] : undefined;
  const download = () => {
    if (!design.file_path) return;
    const ext = design.file_path.split(".").pop() ?? (isPdf ? "pdf" : "jpg");
    downloadMedia(design.file_path, `${design.name} v${design.version}.${ext}`).catch(() => toast.error("No se ha podido descargar el archivo."));
  };

  const act = useMutation({
    mutationFn: async (p: { comment?: string; status?: string }) => {
      if (p.comment) {
        const { data: u } = await supabase.auth.getUser();
        const { error } = await supabase
          .from("design_comments")
          .insert({ design_id: design.id, wedding_id: design.wedding_id, author_id: u.user?.id ?? null, body: p.comment });
        if (error) throw new Error(error.message);
      }
      if (p.status) {
        const { error } = await supabase.rpc("set_design_status", { _design_id: design.id, _status: p.status });
        if (error) throw new Error(error.message);
      }
    },
    onSuccess: (_d, p) => {
      setText("");
      if (p.status === "aprobado") toast.success("Diseño aprobado.");
      else if (p.status === "cambios_solicitados") toast.success("Cambios solicitados.");
      onChanged();
    },
    onError: () => toast.error("No se ha podido guardar."),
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
            {design.name} <span className="text-gold-deep">v{design.version}</span>
          </DialogTitle>
          <DialogDescription>Subido el {formatDateTime(design.created_at)}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="grid min-w-0 content-start gap-3">
            {isPdf ? (
              pdfUrl ? <PdfViewer url={pdfUrl} /> : <p className="rounded-lg bg-secondary p-10 text-center text-sm text-muted-foreground">Abriendo PDF…</p>
            ) : (
              <MediaImage path={design.file_path} alt={`${design.name} versión ${design.version}`} className="max-h-[60vh] w-full rounded-lg object-contain bg-secondary" />
            )}
            {design.file_path && (
              <Button variant="outline" className="justify-self-start" onClick={download}>
                <Download /> Descargar {isPdf ? "PDF" : "imagen"}
              </Button>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin ? (
                <SimpleSelect label="Estado del diseño" className="w-52" value={design.status} onChange={(status) => act.mutate({ status })} options={DESIGN_STATUSES} />
              ) : (
                <Pill tone={tone(design.status)}>{labelOf(DESIGN_STATUSES, design.status)}</Pill>
              )}
              {isAdmin && (
                <Button variant="ghost" size="icon" aria-label="Eliminar diseño" onClick={() => remove.mutate()}>
                  <Trash2 />
                </Button>
              )}
            </div>
            <ul className="grid gap-3">
              {comments.length === 0 && <li className="text-sm text-muted-foreground">Todavía no hay comentarios.</li>}
              {comments.map((c) => (
                <li key={c.id} className={c.author_role === "admin" ? "rounded-lg bg-gold-soft p-3" : "rounded-lg bg-secondary p-3"}>
                  <p className="text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">{c.author_name ?? "Usuario"}</span>
                    {c.author_role ? ` · ${ROLE_LABELS[c.author_role] ?? ""}` : ""} · {formatDateTime(c.created_at)}
                  </p>
                  <p className="mt-1 text-sm whitespace-pre-line">{c.body}</p>
                </li>
              ))}
            </ul>
            <Field label={isAdmin ? "Responder" : "Vuestro comentario"}>
              <Textarea aria-label="Comentario" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={isAdmin ? "" : "Contadnos qué os gustaría cambiar…"} />
            </Field>
            <DialogFooter className="flex-col gap-2 sm:flex-col sm:space-x-0">
              {isAdmin ? (
                <Button disabled={!text.trim() || act.isPending} onClick={() => act.mutate({ comment: text.trim() })}>
                  <MessageSquare /> Enviar comentario
                </Button>
              ) : (
                <>
                  <Button variant="gold" size="xl" disabled={act.isPending || design.status === "aprobado"} onClick={() => act.mutate({ status: "aprobado", ...(text.trim() ? { comment: text.trim() } : {}) })}>
                    <Check /> Aprobar diseño
                  </Button>
                  <Button variant="outline" size="xl" disabled={!text.trim() || act.isPending} onClick={() => act.mutate({ status: "cambios_solicitados", comment: text.trim() })}>
                    <PenLine /> Pedir cambios
                  </Button>
                  <Button variant="ghost" disabled={!text.trim() || act.isPending} onClick={() => act.mutate({ comment: text.trim() })}>
                    Solo comentar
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

function UploadDialog({ weddingId, names, open, onOpenChange, onDone }: { weddingId: string; names: string[]; open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void }) {
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const save = useMutation({
    mutationFn: async () => {
      if (!file) return;
      const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      const file_path = await uploadImage(`weddings/${weddingId}/designs`, file);
      const { error } = await supabase.from("designs").insert({ wedding_id: weddingId, name: name.trim(), file_path, file_type: isPdf ? "pdf" : "image" });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Diseño subido. Planner y novios han sido avisados.");
      setName("");
      setFile(null);
      onOpenChange(false);
      onDone();
    },
    onError: () => toast.error("No se ha podido subir el diseño."),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Subir diseño</DialogTitle>
          <DialogDescription>Si ya existe una pieza con el mismo nombre, se guarda como nueva versión.</DialogDescription>
        </DialogHeader>
        <Field label="Pieza">
          <Input aria-label="Pieza" list="design-names" placeholder="Welcome, Seating plan, Minutas…" value={name} onChange={(e) => setName(e.target.value)} />
          <datalist id="design-names">
            {names.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </Field>
        <div className="flex items-center gap-3">
          <FileButton label="Elegir imagen o PDF" accept=".png,.jpg,.jpeg,.webp,.pdf,image/png,image/jpeg,image/webp,application/pdf" onFiles={(f) => setFile(f[0] ?? null)} />
          {file && <span className="truncate text-sm text-muted-foreground">{file.name}</span>}
        </div>
        <DialogFooter>
          <Button variant="gold" disabled={!name.trim() || !file || save.isPending} onClick={() => save.mutate()}>
            Subir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
