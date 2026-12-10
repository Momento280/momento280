import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download, FileText, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Wedding } from "@/lib/queries";
import { downloadMedia, isPdfPath, mediaFileName, removeImages, uploadFile, uploadImage, useSignedUrls } from "@/lib/media";
import { PdfViewer } from "@/components/pdf-viewer";
import { FileButton, MediaImage } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const isPdf = (file: File) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

function PdfDialog({ path, onClose }: { path: string; onClose: () => void }) {
  const { data } = useSignedUrls([path]);
  const url = data?.[path];
  const name = mediaFileName(path, "Documento del moodboard");
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl break-words">{name}</DialogTitle>
          <DialogDescription>Documento del moodboard</DialogDescription>
        </DialogHeader>
        {url ? <PdfViewer url={url} /> : <p className="rounded-lg bg-secondary p-10 text-center text-sm text-muted-foreground">Abriendo PDF…</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => downloadMedia(path, name).catch(() => toast.error("No se ha podido descargar el archivo."))}>
            <Download /> Descargar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function Moodboard({ wedding, canEdit }: { wedding: Wedding; canEdit: boolean }) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["weddings"] });
  const [viewing, setViewing] = useState<string | null>(null);

  const add = useMutation({
    mutationFn: async (files: File[]) => {
      if (files.some((f) => !isPdf(f) && !f.type.startsWith("image/"))) throw new Error("formato");
      const folder = `weddings/${wedding.id}/moodboard`;
      const paths = await Promise.all(files.map((f) => (isPdf(f) ? uploadFile(folder, f) : uploadImage(folder, f))));
      const { error } = await supabase.from("weddings").update({ moodboard: [...wedding.moodboard, ...paths] }).eq("id", wedding.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: (e) => toast.error(e.message === "formato" ? "Solo se pueden añadir imágenes y PDF." : "No se han podido subir los archivos."),
  });
  const remove = useMutation({
    mutationFn: async (path: string) => {
      const { error } = await supabase.from("weddings").update({ moodboard: wedding.moodboard.filter((p) => p !== path) }).eq("id", wedding.id);
      if (error) throw new Error(error.message);
      await removeImages([path]);
    },
    onSuccess: refresh,
  });

  return (
    <div>
      {wedding.moodboard.length === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía no hay imágenes ni documentos en el moodboard.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {wedding.moodboard.map((p) => {
            const name = mediaFileName(p, "Documento del moodboard");
            return (
              <div key={p} className="relative">
                {isPdfPath(p) ? (
                  <div className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-2 rounded-lg border bg-secondary/60 p-3 text-center" data-testid="moodboard-pdf">
                    <FileText className="size-9 text-gold" aria-hidden />
                    <p className="line-clamp-2 w-full text-sm break-words">{name}</p>
                    <div className="flex flex-wrap justify-center gap-1.5">
                      <Button variant="outline" size="sm" onClick={() => setViewing(p)}>
                        Abrir
                      </Button>
                      <Button variant="outline" size="icon" className="size-8" aria-label={`Descargar ${name}`} onClick={() => downloadMedia(p, name).catch(() => toast.error("No se ha podido descargar el archivo."))}>
                        <Download />
                      </Button>
                    </div>
                  </div>
                ) : (
                  <MediaImage path={p} alt="Imagen del moodboard" className="aspect-[4/5] w-full rounded-lg" />
                )}
                {canEdit && (
                  <button type="button" aria-label={isPdfPath(p) ? `Quitar ${name}` : "Quitar imagen"} onClick={() => remove.mutate(p)} className="absolute top-1.5 right-1.5 rounded-full bg-background/90 p-1 shadow-sm">
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {canEdit && (
        <div className="mt-4">
          <FileButton label="Añadir al moodboard" multiple accept="image/*,application/pdf,.pdf" disabled={add.isPending} onFiles={(f) => add.mutate(f)} />
        </div>
      )}
      {viewing && <PdfDialog path={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
